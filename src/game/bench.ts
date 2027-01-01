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
 * Pairs of arbors whose parts would hit each other, and how each arbor can be held. Wheels on the
 * same layer must clear each other, and no wheel may cut through another arbor's shaft.
 */
export function inspect(b: Bench): { clashes: [number, number][]; support: Map<number, Support> } {
  const pos = positions(b);
  const clashes: [number, number][] = [];
  const support = new Map<number, Support>();
  const gap = (p: BenchArbor, q: BenchArbor): number => {
    const [ax, ay] = pos.get(p.id)!;
    const [bx, by] = pos.get(q.id)!;
    return Math.hypot(ax - bx, ay - by);
  };
  b.arbors.forEach((a, i) => {
    for (const c of b.arbors.slice(i + 1))
      if (wheelsTouch(a, c, gap(a, c))) clashes.push([a.id, c.id]);

    const below: number[] = [];
    const above: number[] = [];
    for (const c of b.arbors) {
      if (c === a) continue;
      const d = gap(a, c);
      for (const w of c.wheels) {
        if (d >= tipRadius(w.teeth) + SHAFT + CLEARANCE) continue;
        if (w.layer < bottomLayer(a)) below.push(c.id);
        else if (w.layer > topLayer(a)) above.push(c.id);
        else if (!meshes(a, c, w.layer)) clashes.push([a.id, c.id]);
      }
    }
    if (below.length && above.length) clashes.push([a.id, below[0]!]);
    support.set(a.id, below.length ? 'above' : 'below');
  });
  return { clashes, support };
}

export const collisions = (b: Bench): [number, number][] => inspect(b).clashes;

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

const TAU = Math.PI * 2;
const STEPS = 96;

/**
 * Swings an arbor round its driver to the free spot nearest `prefer` (by default, where it is).
 * When nowhere is free it takes the spot with the fewest clashes, and they show on the bench.
 */
export function settle(b: Bench, id: number, prefer?: number): Bench {
  const arbor = arborOf(b, id);
  if (!arbor?.from) return b;
  const want = prefer ?? arbor.bearing;
  let best = b;
  let fewest = Infinity;
  for (let i = 0; i <= STEPS && fewest > 0; i++) {
    const swing = (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * TAU) / STEPS;
    const next = replaceArbor(b, { ...arbor, bearing: want + swing });
    const count = collisions(next).length;
    if (count < fewest) [best, fewest] = [next, count];
  }
  return best;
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
  const random = mulberry32(totalTeeth(b) * 31 + b.arbors.length);
  for (let t = 0; t < tries; t++) {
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
