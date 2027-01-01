/**
 * The bench: the train a player is building. It is a tree. The drive arbor is the root, and every
 * other arbor is pushed round by one wheel on the arbor before it. All edits are pure functions
 * that return a new bench, which is what makes undo and saving simple.
 *
 * Lengths are in gear modules, so a wheel's pitch radius is half its tooth count.
 */
import { pitchRadius, tipRadius } from '../core/gear';
import type { Machine } from '../core/mechanism';
import { mulberry32 } from '../core/random';
import { add, mul, neg, ONE, rat, type Rational } from '../core/rational';

export interface BenchWheel {
  layer: number;
  teeth: number;
}

export interface BenchArbor {
  id: number;
  /** The arbor and layer that push this one round. Null for the drive arbor. */
  from: { arbor: number; layer: number } | null;
  /** Direction from the pushing arbor to this one, in radians. */
  bearing: number;
  /** At most one wheel per layer, lowest first. */
  wheels: BenchWheel[];
}

export interface SlotSetting {
  /** Offset between the two centres, as a fraction of the pin's radius. */
  offset: number;
  /** Which way the offset points, in degrees: the direction in which the hand runs fastest. */
  direction: number;
}

export interface Hand {
  arbor: number;
  slot?: SlotSetting;
}

export interface Bench {
  arbors: BenchArbor[];
  /** Which arbor carries the hand for each of the commission's dials. */
  hands: Record<string, Hand>;
  nextId: number;
}

export const LAYERS = 6;
/** As many arbors as a bench will hold. */
export const MAX_ARBORS = 60;
export const ROOT = 0;
/** Radius of an arbor's steel shaft. */
export const SHAFT = 1.4;
/** Air left between things that must not touch. */
const CLEARANCE = 0.5;

export function emptyBench(startTeeth?: number): Bench {
  return {
    arbors: [
      {
        id: ROOT,
        from: null,
        bearing: 0,
        wheels: startTeeth ? [{ layer: 0, teeth: startTeeth }] : [],
      },
    ],
    hands: {},
    nextId: 1,
  };
}

export const arborOf = (b: Bench, id: number): BenchArbor | undefined =>
  b.arbors.find((a) => a.id === id);
export const wheelOn = (a: BenchArbor | undefined, layer: number): BenchWheel | undefined =>
  a?.wheels.find((w) => w.layer === layer);
export const totalTeeth = (b: Bench): number =>
  b.arbors.reduce((sum, a) => sum + a.wheels.reduce((s, w) => s + w.teeth, 0), 0);
export const wheelCount = (b: Bench): number => b.arbors.reduce((n, a) => n + a.wheels.length, 0);

const byLayer = (a: BenchWheel, b: BenchWheel): number => a.layer - b.layer;
const replaceArbor = (b: Bench, arbor: BenchArbor): Bench => ({
  ...b,
  arbors: b.arbors.map((a) => (a.id === arbor.id ? arbor : a)),
});

/** Centre of every arbor, by id. Parents always come before children in `arbors`. */
export function positions(b: Bench): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  for (const a of b.arbors) {
    if (!a.from) {
      out.set(a.id, [0, 0]);
      continue;
    }
    const [px, py] = out.get(a.from.arbor)!;
    const d = meshDistance(b, a);
    out.set(a.id, [px + d * Math.cos(a.bearing), py + d * Math.sin(a.bearing)]);
  }
  return out;
}

function meshDistance(b: Bench, a: BenchArbor): number {
  const driver = wheelOn(arborOf(b, a.from!.arbor), a.from!.layer);
  const driven = wheelOn(a, a.from!.layer);
  return pitchRadius(driver?.teeth ?? 0) + pitchRadius(driven?.teeth ?? 0);
}

const topLayer = (a: BenchArbor): number => a.wheels.at(-1)?.layer ?? 0;
const bottomLayer = (a: BenchArbor): number => a.wheels[0]?.layer ?? 0;

/**
 * How an arbor is held: standing on the plate below, or hung from a bridge above when a wheel is
 * in the way underneath.
 */
export type Support = 'below' | 'above';

/**
 * What two arbors `d` apart do to each other: how many of their parts hit, and whether a wheel of
 * one is in the way of the other's shaft, below it or above it.
 */
interface Meeting {
  hits: number;
  pBelow: boolean;
  pAbove: boolean;
  qBelow: boolean;
  qAbove: boolean;
}

function meet(p: BenchArbor, q: BenchArbor, d: number): Meeting {
  const m = { hits: 0, pBelow: false, pAbove: false, qBelow: false, qAbove: false };
  if (wheelsTouch(p, q, d)) m.hits++;
  for (const w of q.wheels) {
    if (d >= tipRadius(w.teeth) + SHAFT + CLEARANCE) continue;
    if (w.layer < bottomLayer(p)) m.pBelow = true;
    else if (w.layer > topLayer(p)) m.pAbove = true;
    else if (!meshes(p, q, w.layer)) m.hits++;
  }
  for (const w of p.wheels) {
    if (d >= tipRadius(w.teeth) + SHAFT + CLEARANCE) continue;
    if (w.layer < bottomLayer(q)) m.qBelow = true;
    else if (w.layer > topLayer(q)) m.qAbove = true;
    else if (!meshes(p, q, w.layer)) m.hits++;
  }
  return m;
}

/**
 * Pairs of arbors whose parts would hit each other, and how each arbor can be held. Wheels on the
 * same layer must clear each other, and no wheel may cut through another arbor's shaft.
 */
export function inspect(b: Bench): { clashes: [number, number][]; support: Map<number, Support> } {
  const pos = positions(b);
  const clashes: [number, number][] = [];
  const below = new Map<number, number>();
  const above = new Set<number>();
  b.arbors.forEach((p, i) => {
    const [px, py] = pos.get(p.id)!;
    for (const q of b.arbors.slice(i + 1)) {
      const [qx, qy] = pos.get(q.id)!;
      const m = meet(p, q, Math.hypot(px - qx, py - qy));
      if (m.hits) clashes.push([p.id, q.id]);
      if (m.pBelow && !below.has(p.id)) below.set(p.id, q.id);
      if (m.qBelow && !below.has(q.id)) below.set(q.id, p.id);
      if (m.pAbove) above.add(p.id);
      if (m.qAbove) above.add(q.id);
    }
  });
  // With something in the way both below and above, there's nowhere to hold it from.
  for (const [id, by] of below) if (above.has(id)) clashes.push([id, by]);
  const support = new Map<number, Support>(
    b.arbors.map((a) => [a.id, below.has(a.id) ? 'above' : 'below']),
  );
  return { clashes, support };
}

export const collisions = (b: Bench): [number, number][] => inspect(b).clashes;

/**
 * The thickest arbor there's room for, in modules, when the machine is made for real. It has to
 * fit inside every wheel, pass the wheels of other arbors, and not run into another arbor.
 */
export function arborRoom(b: Bench): number {
  const pos = positions(b);
  const { support } = inspect(b);
  // The layers a shaft passes through: up from the plate, or down from the bridge.
  const span = (a: BenchArbor): [number, number] =>
    support.get(a.id) === 'above' ? [bottomLayer(a), Infinity] : [-Infinity, topLayer(a)];
  let room = Infinity;
  for (const p of b.arbors) {
    const [low, high] = span(p);
    for (const w of p.wheels) room = Math.min(room, w.teeth - 2.5);
    for (const q of b.arbors) {
      if (p === q) continue;
      const [[px, py], [qx, qy]] = [pos.get(p.id)!, pos.get(q.id)!];
      const d = Math.hypot(px - qx, py - qy);
      const [from, to] = span(q);
      if (low <= to && from <= high) room = Math.min(room, d);
      for (const w of q.wheels) {
        if (w.layer < low || w.layer > high || meshes(p, q, w.layer)) continue;
        room = Math.min(room, 2 * (d - tipRadius(w.teeth)));
      }
    }
  }
  return room;
}

const meshes = (p: BenchArbor, q: BenchArbor, layer: number): boolean =>
  (q.from?.arbor === p.id && q.from.layer === layer) ||
  (p.from?.arbor === q.id && p.from.layer === layer);

const wheelsTouch = (p: BenchArbor, q: BenchArbor, d: number): boolean =>
  p.wheels.some((w) => {
    const other = wheelOn(q, w.layer);
    return (
      !!other &&
      !meshes(p, q, w.layer) &&
      d < tipRadius(w.teeth) + tipRadius(other.teeth) + CLEARANCE
    );
  });

/**
 * Counts the clashes for each place an arbor could swing to. Swinging it carries along everything
 * it drives without turning it, so only pairs with one arbor in that group and one outside it
 * need checking again. Returns a function of how far the group has moved.
 */
function swingCounter(b: Bench, id: number): (dx: number, dy: number) => number {
  const pos = positions(b);
  const group = new Set([id]);
  for (const a of b.arbors) if (a.from && group.has(a.from.arbor)) group.add(a.id);
  const n = b.arbors.length;
  const at = b.arbors.map((a) => pos.get(a.id)!);
  const moves = b.arbors.map((a) => group.has(a.id));
  let fixed = 0;
  const [below, above] = [new Uint8Array(n), new Uint8Array(n)];
  const [under, over] = [new Uint8Array(n), new Uint8Array(n)];
  const across: [number, number][] = [];
  const note = (m: Meeting, i: number, j: number, low: Uint8Array, high: Uint8Array): void => {
    if (m.pBelow) low[i] = 1;
    if (m.pAbove) high[i] = 1;
    if (m.qBelow) low[j] = 1;
    if (m.qAbove) high[j] = 1;
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (moves[i] !== moves[j]) {
        across.push([i, j]);
        continue;
      }
      const d = Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1]);
      const m = meet(b.arbors[i]!, b.arbors[j]!, d);
      fixed += m.hits;
      note(m, i, j, below, above);
    }
  }
  return (dx, dy) => {
    let count = fixed;
    under.set(below);
    over.set(above);
    for (const [i, j] of across) {
      const s = moves[i] ? 1 : -1;
      const d = Math.hypot(at[i]![0] - at[j]![0] + s * dx, at[i]![1] - at[j]![1] + s * dy);
      const m = meet(b.arbors[i]!, b.arbors[j]!, d);
      count += m.hits;
      note(m, i, j, under, over);
    }
    for (let i = 0; i < n; i++) if (under[i] && over[i]) count++;
    return count;
  };
}

const TAU = Math.PI * 2;
const STEPS = 96;
/** Pairs of arbors that `tidy` can afford to compare for each try it's allowed. */
const WORK = 15000;

/**
 * Swings an arbor round its driver to the free spot nearest `prefer` (by default, where it is).
 * When nowhere is free it takes the spot with the fewest clashes, and they show on the bench.
 */
export function settle(b: Bench, id: number, prefer?: number): Bench {
  const arbor = arborOf(b, id);
  if (!arbor?.from) return b;
  const want = prefer ?? arbor.bearing;
  const clashesAt = swingCounter(b, id);
  const reach = meshDistance(b, arbor);
  const [x, y] = [reach * Math.cos(arbor.bearing), reach * Math.sin(arbor.bearing)];
  let best = arbor.bearing;
  let fewest = Infinity;
  for (let i = 0; i <= STEPS && fewest > 0; i++) {
    const bearing = want + (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * TAU) / STEPS;
    const count = clashesAt(reach * Math.cos(bearing) - x, reach * Math.sin(bearing) - y);
    if (count < fewest) [best, fewest] = [bearing, count];
  }
  return replaceArbor(b, { ...arbor, bearing: best });
}

/** Settles every arbor in turn, for edits that move a whole branch. */
function settleAll(b: Bench): Bench {
  let out = b;
  for (let pass = 0; pass < 2; pass++) {
    for (const a of b.arbors) {
      if (collisions(out).length === 0) return out;
      if (a.from) out = settle(out, a.id);
    }
  }
  return collisions(out).length ? tidy(out) : out;
}

/**
 * Lays the whole bench out again from scratch, trying different arrangements until nothing
 * clashes. The same bench always gives the same layout. If every try clashes it keeps the best one,
 * counting the layout it was given.
 */
export function tidy(b: Bench, tries = 60): Bench {
  let best = b;
  let fewest = collisions(b).length;
  const n = b.arbors.length;
  const random = mulberry32(totalTeeth(b) * 31 + n);
  // One try on a big bench is a lot of work, so it gets fewer of them and the screen never hangs.
  const most = Math.min(tries, Math.ceil((tries * WORK) / (n * n * (n + STEPS))));
  for (let t = 0; t < most; t++) {
    // Place the arbors one at a time, each from a random direction, around those already placed.
    let out: Bench = { ...b, arbors: [b.arbors[0]!] };
    for (const a of b.arbors.slice(1)) {
      out = settle({ ...out, arbors: [...out.arbors, a] }, a.id, random() * TAU);
    }
    const count = collisions(out).length;
    if (!count) return out;
    if (count < fewest) [best, fewest] = [out, count];
  }
  return best;
}

/** The bearing that points a new arbor away from the middle of what's already there. */
function outward(b: Bench, id: number): number {
  const pos = positions(b);
  const [x, y] = pos.get(id)!;
  let [cx, cy] = [0, 0];
  for (const [px, py] of pos.values()) {
    cx += px / pos.size;
    cy += py / pos.size;
  }
  if (Math.hypot(x - cx, y - cy) < 1) return -0.4;
  // A quarter turn off straight out keeps trains curled up rather than marching off the bench.
  return Math.atan2(y - cy, x - cx) + 1.1;
}

/**
 * Adds an arbor whose new wheel meshes with the wheel on `layer` of arbor `id`. Returns the same
 * bench if there's no such wheel or no room for another arbor.
 */
export function addMesh(b: Bench, id: number, layer: number, teeth: number): Bench {
  if (!wheelOn(arborOf(b, id), layer) || b.arbors.length >= MAX_ARBORS) return b;
  const next: BenchArbor = {
    id: b.nextId,
    from: { arbor: id, layer },
    bearing: outward(b, id),
    wheels: [{ layer, teeth }],
  };
  const grown: Bench = { ...b, arbors: [...b.arbors, next], nextId: b.nextId + 1 };
  return settle(grown, next.id);
}

/** The layer a new wheel on this arbor would go to, or null when the arbor is full. */
export function freeLayer(a: BenchArbor): number | null {
  if (!a.wheels.length) return 0;
  const up = topLayer(a) + 1;
  if (up < LAYERS) return up;
  for (let l = LAYERS - 1; l >= 0; l--) if (!wheelOn(a, l)) return l;
  return null;
}

/** Fixes another wheel to an arbor, so that the two turn together. */
export function addWheel(b: Bench, id: number, teeth: number): Bench {
  const a = arborOf(b, id);
  const layer = a && freeLayer(a);
  if (!a || layer === null || layer === undefined) return b;
  const wheels = [...a.wheels, { layer, teeth }].sort(byLayer);
  return settleAll(replaceArbor(b, { ...a, wheels }));
}

export function setTeeth(b: Bench, id: number, layer: number, teeth: number): Bench {
  const a = arborOf(b, id);
  if (!a || !wheelOn(a, layer)) return b;
  const wheels = a.wheels.map((w) => (w.layer === layer ? { ...w, teeth } : w));
  return settleAll(replaceArbor(b, { ...a, wheels }));
}

/** Removes an arbor and everything it drives. The drive arbor only loses its wheels. */
export function removeArbor(b: Bench, id: number): Bench {
  const gone = new Set<number>([id]);
  for (const a of b.arbors) if (a.from && gone.has(a.from.arbor)) gone.add(a.id);
  const hands = Object.fromEntries(Object.entries(b.hands).filter(([, h]) => !gone.has(h.arbor)));
  const arbors = b.arbors
    .filter((a) => a.id === ROOT || !gone.has(a.id))
    .map((a) => (a.id === ROOT && id === ROOT ? { ...a, wheels: [] } : a));
  return { ...b, arbors, hands };
}

/** Removes one wheel, along with any arbor it was driving or being driven by. */
export function removeWheel(b: Bench, id: number, layer: number): Bench {
  const a = arborOf(b, id);
  if (!a) return b;
  if (a.from?.layer === layer) return removeArbor(b, id);
  let out = b;
  for (const c of b.arbors) {
    if (c.from?.arbor === id && c.from.layer === layer) out = removeArbor(out, c.id);
  }
  return replaceArbor(out, { ...a, wheels: a.wheels.filter((w) => w.layer !== layer) });
}

/** Puts a dial's hand on an arbor, keeping any pin-and-slot setting it had. */
export function setHand(b: Bench, goal: string, arbor: number | null, slot?: SlotSetting): Bench {
  const { [goal]: old, ...rest } = b.hands;
  if (arbor === null) return { ...b, hands: rest };
  return { ...b, hands: { ...rest, [goal]: { arbor, slot: slot ?? old?.slot } } };
}

/**
 * Turns of an arbor per turn of the drive. Positive turns the same way as the drive.
 *
 * With `arm`, the whole train rides on the turning arm and the root wheel is bolted to the bench,
 * so an arbor's speed is the arm's own turn plus whatever rolling round the fixed wheel adds.
 */
export function rateOf(b: Bench, id: number, arm = false): Rational {
  let speed: Rational = ONE;
  let a = arborOf(b, id);
  while (a?.from) {
    const driver = wheelOn(arborOf(b, a.from.arbor), a.from.layer);
    const driven = wheelOn(a, a.from.layer);
    speed = neg(mul(speed, rat(driver?.teeth ?? 0, driven?.teeth ?? 1)));
    a = arborOf(b, a.from.arbor);
  }
  return arm ? add(ONE, neg(speed)) : speed;
}

/** The meshing pairs from the drive to an arbor: [driver teeth, driven teeth], in order. */
export function trainTo(b: Bench, id: number): [number, number][] {
  const out: [number, number][] = [];
  let a = arborOf(b, id);
  while (a?.from) {
    const parent = arborOf(b, a.from.arbor);
    out.unshift([wheelOn(parent, a.from.layer)?.teeth ?? 0, wheelOn(a, a.from.layer)?.teeth ?? 1]);
    a = parent;
  }
  return out;
}

export interface BenchMachine {
  machine: Machine;
  /** Index in `machine.arbors` of each bench arbor, by id. */
  index: Map<number, number>;
  /** Index in `machine.arbors` of the arbor that each dial's hand sits on. */
  hands: Map<string, number>;
}

/** The bench as a general mechanism, for running and drawing. */
export function toMachine(b: Bench, arm = false): BenchMachine {
  const pos = positions(b);
  const machine: Machine = { arbors: [], wheels: [], meshes: [], slots: [], input: 0 };
  const index = new Map<number, number>();
  if (arm) machine.arbors.push({ name: 'arm', x: 0, y: 0 });
  const wheelAt = new Map<string, number>();
  for (const a of b.arbors) {
    const [x, y] = pos.get(a.id)!;
    const i = machine.arbors.length;
    index.set(a.id, i);
    machine.arbors.push(
      !arm ? { x, y } : a.id === ROOT ? { x, y, fixed: true } : { x, y, carrier: 0 },
    );
    for (const w of a.wheels) {
      wheelAt.set(`${a.id}/${w.layer}`, machine.wheels.length);
      machine.wheels.push({ arbor: i, teeth: w.teeth, layer: w.layer });
    }
    if (a.from) {
      machine.meshes.push([
        wheelAt.get(`${a.from.arbor}/${a.from.layer}`)!,
        wheelAt.get(`${a.id}/${a.from.layer}`)!,
      ]);
    }
  }
  const hands = new Map<string, number>();
  for (const [goal, h] of Object.entries(b.hands)) {
    const from = index.get(h.arbor)!;
    if (!h.slot?.offset) {
      hands.set(goal, from);
      continue;
    }
    const direction = (h.slot.direction * Math.PI) / 180;
    const shift = h.slot.offset * PIN_RADIUS;
    const at = machine.arbors[from]!;
    hands.set(goal, machine.arbors.length);
    machine.slots!.push({ from, to: machine.arbors.length, offset: h.slot.offset, direction });
    machine.arbors.push({
      ...at,
      fixed: false,
      x: at.x + shift * Math.cos(direction),
      y: at.y + shift * Math.sin(direction),
    });
  }
  return { machine, index, hands };
}

/** Radius of the pin in a pin-and-slot coupling. */
export const PIN_RADIUS = 7;
