/**
 * The kinematics of a gear mechanism of any shape: plain trains, epicyclic gearing (arbors that
 * ride on other arbors) and pin-and-slot couplings.
 *
 * Meshing wheels give linear equations between arbor speeds, which are solved exactly. A pin and
 * slot isn't linear, so the arbor it drives becomes a fresh unknown that the rest is expressed in
 * terms of, and its angle is worked out when the machine is posed.
 */
import { meshPhase, mod } from './gear';
import { add, isZero, mul, ONE, rat, sub, toNumber, ZERO, div, type Rational } from './rational';

export interface Arbor {
  name?: string;
  /** Position in module units: in the room, or in the frame of `carrier` when it rides on one. */
  x: number;
  y: number;
  /** Index of the arbor whose arm carries this one round. */
  carrier?: number;
  /** Bolted to the frame, so it never turns. */
  fixed?: boolean;
  /** Extra rotation in radians, for an arbor slipped round by hand when the machine was set. */
  set?: number;
}

export interface Wheel {
  arbor: number;
  teeth: number;
  /** Height of the wheel in the stack; only wheels on the same layer can touch. */
  layer: number;
  /** Gear module relative to the machine's unit; 1 unless a train needs its own scale. */
  module?: number;
  /** A ring gear, with its teeth on the inside. */
  ring?: boolean;
}

export interface PinSlot {
  /** The arbor with the pin, and the arbor with the slot that the pin pushes round. */
  from: number;
  to: number;
  /**
   * Distance between the two centres divided by the pin's radius; 0 is an ordinary coupling. It
   * has to be less than 1, or the slot would rock to and fro instead of going round.
   */
  offset: number;
  /** Direction from the pin's centre to the slot's centre, in radians. */
  direction: number;
}

export interface Machine {
  arbors: Arbor[];
  wheels: Wheel[];
  /** Pairs of indices into `wheels`. */
  meshes: [number, number][];
  slots?: PinSlot[];
  /** The arbor that is turned by hand, weight or spring. */
  input: number;
}

export type Solution =
  | {
      ok: true;
      /**
       * Turns of each arbor per turn of each source. Source 0 is the input; source k is the arbor
       * driven by slot k - 1.
       */
      rates: Rational[][];
    }
  /** `jammed`: two routes disagree about an arbor's speed. `loose`: nothing drives the arbor. */
  | { ok: false; reason: 'jammed' | 'loose'; arbor: number };

/** How many arms an arbor rides on, one on top of another. */
function depth(m: Machine, arbor: number): number {
  const c = m.arbors[arbor]!.carrier;
  return c === undefined ? 0 : 1 + depth(m, c);
}

/**
 * The arms that really move an arbor's centre, innermost first. An arm that carries something at
 * its own centre only spins it, and one that's bolted down moves nothing, so those don't count.
 */
function sweptBy(m: Machine, arbor: number): number[] {
  const { carrier, x, y } = m.arbors[arbor]!;
  if (carrier === undefined) return [];
  const rest = sweptBy(m, carrier);
  return m.arbors[carrier]!.fixed || (x === 0 && y === 0) ? rest : [...rest, carrier];
}

/** Where an arbor stands before anything turns. */
function standing(m: Machine, set: readonly number[], arbor: number): [number, number] {
  const { carrier, x, y } = m.arbors[arbor]!;
  if (carrier === undefined) return [x, y];
  const [cx, cy] = standing(m, set, carrier);
  const [c, s] = [Math.cos(set[carrier]!), Math.sin(set[carrier]!)];
  return [cx + x * c - y * s, cy + x * s + y * c];
}

/**
 * The arm a pair of meshing wheels turns on, if any: the one that swings their centres round each
 * other. The answer doesn't depend on which wheel is given first.
 */
function carrierOf(m: Machine, set: readonly number[], a: number, b: number): number | undefined {
  const [p, q] = [sweptBy(m, a), sweptBy(m, b)];
  const [armA, armB] = [p.at(-1), q.at(-1)];
  if (armA === undefined || armB === undefined || armA === armB) return armA ?? armB;
  // Two different arms. If one of them is centred on the other wheel, it's taking its own wheel
  // round that one.
  const centred = (arm: number, other: number): boolean => {
    const [x0, y0] = standing(m, set, arm);
    const [x1, y1] = standing(m, set, other);
    return Math.hypot(x0 - x1, y0 - y1) < 1e-6;
  };
  const [aRoundB, bRoundA] = [centred(armA, b), centred(armB, a)];
  if (aRoundB !== bRoundA) return aRoundB ? armA : armB;
  // Otherwise take the outermost. Arms side by side have to turn together for the wheels to stay
  // in mesh, so then either will do.
  if (p.length !== q.length) return p.length > q.length ? armA : armB;
  return Math.min(armA, armB);
}

export function solve(m: Machine): Solution {
  const count = m.arbors.length;
  const slots = m.slots ?? [];
  if (!slots.every((s) => s.offset >= 0 && s.offset < 1)) {
    throw new RangeError('a slot’s offset must be at least 0 and less than 1');
  }
  const sources = 1 + slots.length;
  const width = count + sources;
  const set = settings(m);
  const rows: Rational[][] = [];
  const blank = (): Rational[] => Array.from({ length: width }, () => ZERO);

  // Each row reads: sum(coefficient * speed) = sum(coefficient * source).
  const pin = (arbor: number, source: number | null): void => {
    const row = blank();
    row[arbor] = ONE;
    if (source !== null) row[count + source] = ONE;
    rows.push(row);
  };
  pin(m.input, 0);
  slots.forEach((s, i) => {
    if (s.offset) return pin(s.to, i + 1);
    // With no offset the two arbors simply turn together.
    const row = blank();
    row[s.to] = add(row[s.to]!, ONE);
    row[s.from] = sub(row[s.from]!, ONE);
    rows.push(row);
  });
  m.arbors.forEach((a, i) => {
    if (a.fixed) pin(i, null);
  });

  for (const [i, j] of m.meshes) {
    const a = m.wheels[i]!;
    const b = m.wheels[j]!;
    const row = blank();
    const na = rat(a.teeth);
    // Outside teeth turn each other backwards; a ring turns the same way as the wheel inside it.
    const nb = a.ring || b.ring ? rat(-b.teeth) : rat(b.teeth);
    row[a.arbor] = add(row[a.arbor]!, na);
    row[b.arbor] = add(row[b.arbor]!, nb);
    const c = carrierOf(m, set, a.arbor, b.arbor);
    if (c !== undefined) row[c] = sub(row[c]!, add(na, nb));
    rows.push(row);
  }

  // Gauss-Jordan elimination over exact fractions.
  const pivotRow = new Array<number>(count).fill(-1);
  let r = 0;
  for (let col = 0; col < count && r < rows.length; col++) {
    const at = rows.findIndex((row, i) => i >= r && !isZero(row[col]!));
    if (at < 0) continue;
    [rows[r], rows[at]] = [rows[at]!, rows[r]!];
    const lead = rows[r]!;
    const scale = lead[col]!;
    for (let k = 0; k < width; k++) lead[k] = div(lead[k]!, scale);
    rows.forEach((row, i) => {
      if (i === r || isZero(row[col]!)) return;
      const f = row[col]!;
      for (let k = 0; k < width; k++) row[k] = sub(row[k]!, mul(f, lead[k]!));
    });
    pivotRow[col] = r++;
  }
  for (let i = r; i < rows.length; i++) {
    if (rows[i]!.some((v) => !isZero(v))) return { ok: false, reason: 'jammed', arbor: m.input };
  }
  const loose = pivotRow.indexOf(-1);
  if (loose >= 0) return { ok: false, reason: 'loose', arbor: loose };
  const rates = pivotRow.map((i) => rows[i]!.slice(count));
  const { ring } = slotOrder(m, rates);
  if (ring !== null) return { ok: false, reason: 'jammed', arbor: slots[ring]!.to };
  return { ok: true, rates };
}

/**
 * The slots sorted so that each one comes after any that help to turn its pin. `ring` is a slot
 * that ends up turning its own pin, if there is one.
 */
function slotOrder(m: Machine, rates: Rational[][]): { order: number[]; ring: number | null } {
  const slots = m.slots ?? [];
  const order: number[] = [];
  const open = new Set<number>();
  let ring: number | null = null;
  const visit = (k: number): void => {
    if (order.includes(k)) return;
    if (open.has(k)) {
      ring ??= k;
      return;
    }
    open.add(k);
    const { from } = slots[k]!;
    const { carrier } = m.arbors[from]!;
    slots.forEach((_, j) => {
      const turns = (arbor: number): boolean => !isZero(rates[arbor]![j + 1]!);
      if (turns(from) || (carrier !== undefined && turns(carrier))) visit(j);
    });
    order.push(k);
  };
  slots.forEach((_, k) => visit(k));
  return { order, ring };
}

/** Each arbor's `set`, passed on through any coupling that has no offset. */
function settings(m: Machine): number[] {
  const of = (arbor: number, seen: readonly number[]): number => {
    const own = m.arbors[arbor]!.set ?? 0;
    const link = m.slots?.find((s) => s.to === arbor && !s.offset);
    return link && !seen.includes(link.from) ? own + of(link.from, [...seen, arbor]) : own;
  };
  return m.arbors.map((_, i) => of(i, []));
}

/** How far a slotted arbor runs ahead of its pin, in radians. */
export function slotLead(pinAngle: number, offset: number, direction: number): number {
  const a = pinAngle - direction;
  return Math.atan2(offset * Math.sin(a), 1 - offset * Math.cos(a));
}

/** Poses a solved machine: give it the input's rotation and it works out everything else. */
export interface Poser {
  /** Writes every arbor's rotation (radians, unwrapped) for `turns` turns of the input. */
  angles(turns: number, out: Float64Array): void;
  /** Writes every arbor's position as x, y pairs, given the rotations from `angles`. */
  positions(angles: Float64Array, out: Float64Array): void;
  /** Extra rotation of each wheel on its arbor, so that the teeth interlock. */
  phases: Float64Array;
  /**
   * Meshes where tooth meets tooth whatever the phases. It only happens when wheels form a closed
   * loop, because the last mesh of the loop has no freedom left.
   */
  clashes: [number, number][];
}

const TAU = Math.PI * 2;

export function makePoser(m: Machine, rates: Rational[][]): Poser {
  const slots = m.slots ?? [];
  const sources = 1 + slots.length;
  const rate = rates.map((row) => Float64Array.from(row, toNumber));
  const source = new Float64Array(sources);
  const set = settings(m);
  const { order: slotsInOrder } = slotOrder(m, rates);

  const sum = (arbor: number): number => {
    const row = rate[arbor]!;
    let v = 0;
    for (let k = 0; k < sources; k++) v += row[k]! * source[k]!;
    return v + set[arbor]!;
  };

  const angles = (turns: number, out: Float64Array): void => {
    source.fill(0);
    source[0] = turns * TAU;
    for (const k of slotsInOrder) {
      const s = slots[k]!;
      const c = m.arbors[s.from]!.carrier;
      const pinAngle = sum(s.from);
      const arm = c === undefined ? 0 : sum(c);
      source[k + 1] = pinAngle + slotLead(pinAngle - arm, s.offset, s.direction);
    }
    for (let i = 0; i < rate.length; i++) out[i] = sum(i);
  };

  const order = carrierOrder(m);
  const positions = (ang: Float64Array, out: Float64Array): void => {
    for (const i of order) {
      const a = m.arbors[i]!;
      if (a.carrier === undefined) {
        out[i * 2] = a.x;
        out[i * 2 + 1] = a.y;
        continue;
      }
      const c = Math.cos(ang[a.carrier]!);
      const s = Math.sin(ang[a.carrier]!);
      out[i * 2] = out[a.carrier * 2]! + a.x * c - a.y * s;
      out[i * 2 + 1] = out[a.carrier * 2 + 1]! + a.x * s + a.y * c;
    }
  };

  return { angles, positions, ...wheelPhases(m, angles, positions) };
}

/** Arbors sorted so that every carrier comes before what it carries. */
function carrierOrder(m: Machine): number[] {
  return m.arbors.map((_, i) => i).sort((a, b) => depth(m, a) - depth(m, b));
}

function wheelPhases(
  m: Machine,
  angles: Poser['angles'],
  positions: Poser['positions'],
): Pick<Poser, 'phases' | 'clashes'> {
  const ang = new Float64Array(m.arbors.length);
  const pos = new Float64Array(m.arbors.length * 2);
  angles(0, ang);
  positions(ang, pos);
  const phases = new Float64Array(m.wheels.length);
  const done = new Set<number>();
  /** The phase that fits wheel j's gaps to wheel i's teeth. */
  const phaseFrom = (i: number, j: number): number => {
    const a = m.wheels[i]!;
    const b = m.wheels[j]!;
    const bearing = Math.atan2(
      pos[b.arbor * 2 + 1]! - pos[a.arbor * 2 + 1]!,
      pos[b.arbor * 2]! - pos[a.arbor * 2]!,
    );
    const rot = ang[a.arbor]! + phases[i]!;
    const wanted =
      a.ring || b.ring ? ringPhase(a, rot, b, bearing) : meshPhase(a.teeth, rot, b.teeth, bearing);
    return mod(wanted - ang[b.arbor]!, TAU / b.teeth);
  };
  const visit = (i: number): void => {
    done.add(i);
    for (const [p, q] of m.meshes) {
      const j = p === i ? q : q === i ? p : -1;
      if (j < 0 || done.has(j)) continue;
      phases[j] = phaseFrom(i, j);
      visit(j);
    }
  };
  m.wheels.forEach((_, i) => {
    if (!done.has(i)) visit(i);
  });
  // How far out of step each mesh is, in teeth. Backlash takes up a small part of a tooth.
  const clashes = m.meshes.filter(([i, j]) => {
    const out = ((phaseFrom(i, j) - phases[j]!) * m.wheels[j]!.teeth) / TAU;
    return Math.abs(out - Math.round(out)) > 0.01;
  });
  return { phases, clashes };
}

/**
 * Like meshPhase, for a wheel inside a ring. A ring at rotation 0 has a tooth SPACE on its +x
 * axis, so the two line up tooth to space along the line of centres.
 */
function ringPhase(a: Wheel, rotationA: number, b: Wheel, bearing: number): number {
  // The contact lies beyond the inner wheel, on the side away from the ring's centre.
  const contact = a.ring ? bearing : bearing + Math.PI;
  const u = ((contact - rotationA) * a.teeth) / TAU;
  return mod(contact - (u * TAU) / b.teeth, TAU / b.teeth);
}

/**
 * Every arbor's long-run speed relative to the input. A pin and slot hurries and dawdles, but it
 * never gains a turn on its pin, so on average the two go at the same rate.
 */
export function averageRates(m: Machine): Rational[] | null {
  const s = solve(m);
  if (!s.ok) return null;
  const slots = m.slots ?? [];
  const source: Rational[] = [ONE, ...slots.map(() => ZERO)];
  const mean = (arbor: number): Rational =>
    source.reduce((v, x, k) => add(v, mul(s.rates[arbor]![k]!, x)), ZERO);
  for (const k of slotOrder(m, s.rates).order) source[k + 1] = mean(slots[k]!.from);
  return m.arbors.map((_, i) => mean(i));
}

/** An arbor's exact speed relative to the input, for a machine without slots. */
export function speedOf(m: Machine, arbor: number): Rational | null {
  const s = solve(m);
  return s.ok ? s.rates[arbor]![0]! : null;
}
