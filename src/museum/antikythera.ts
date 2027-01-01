/**
 * The Antikythera mechanism's gearwork, following the published reconstruction: every wheel has
 * the tooth count it has there, and sits on the same shaft. The layout is spread out a little so
 * that the dials on the back can be seen from the front.
 *
 * Shafts are named as in the literature: b is the main drive's, e carries the Moon's turntable.
 */
import { tipRadius } from '../core/gear';
import type { Machine } from '../core/mechanism';

type Point = [number, number];

/** Teeth and height of each wheel, by its usual name. */
const WHEELS = {
  a1: [48, 7],
  b1: [223, 7],
  b2: [64, 6],
  c1: [38, 6],
  c2: [48, 5],
  d1: [24, 5],
  d2: [127, 4],
  e2: [32, 4],
  e5: [50, 2],
  k1: [50, 2],
  k2: [50, 3],
  e6: [50, 3],
  e1: [32, 5],
  b3: [32, 5],
  l1: [38, 6],
  l2: [53, 5],
  m1: [96, 5],
  m2: [15, 6],
  m3: [27, 1],
  n1: [53, 6],
  n2: [57, 8],
  o1: [60, 8],
  e3: [223, 1],
  e4: [188, 0],
  f1: [53, 0],
  f2: [30, 2],
  g1: [54, 2],
} as const;
export type WheelName = keyof typeof WHEELS;

const ARBORS: Record<string, readonly WheelName[]> = {
  a: ['a1'],
  b: ['b1', 'b2'],
  c: ['c1', 'c2'],
  d: ['d1', 'd2'],
  /** Tube that brings the Moon's mean motion on to the turntable. */
  eIn: ['e2', 'e5'],
  table: ['e3', 'e4'],
  k1: ['k1'],
  k2: ['k2'],
  eOut: ['e6', 'e1'],
  moon: ['b3'],
  l: ['l1', 'l2'],
  m: ['m1', 'm2', 'm3'],
  n: ['n1', 'n2'],
  o: ['o1'],
  f: ['f1', 'f2'],
  g: ['g1'],
};
const NAMES = Object.keys(ARBORS);
export const arborIndex = (name: string): number => NAMES.indexOf(name);

const MESHES: readonly [WheelName, WheelName][] = [
  ['a1', 'b1'],
  ['b2', 'c1'],
  ['c2', 'd1'],
  ['d2', 'e2'],
  ['e5', 'k1'],
  ['k2', 'e6'],
  ['e1', 'b3'],
  ['b2', 'l1'],
  ['l2', 'm1'],
  ['m3', 'e3'],
  ['m2', 'n1'],
  ['n2', 'o1'],
  ['e4', 'f1'],
  ['f2', 'g1'],
];
const gap = (p: WheelName, q: WheelName): number => (WHEELS[p][0] + WHEELS[q][0]) / 2;

/** Directions, in degrees, that fix where everything goes. */
export interface Plan {
  a: number;
  c: number;
  l: number;
  n: number;
  o: number;
  f: number;
  g: number;
  /** Which of the two places where d and m would fit. */
  d: 1 | -1;
  m: 1 | -1;
}

/** Found by a search for the most compact layout that leaves room round everything. */
export const PLAN: Plan = {
  a: 60.3,
  c: 172.3,
  l: 73.6,
  n: 15.9,
  o: 237.1,
  f: 107.8,
  g: 354.5,
  d: 1,
  m: -1,
};

const from = (p: Point, r: number, deg: number): Point => {
  const a = (deg * Math.PI) / 180;
  return [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)];
};
/** Where circles of radius r round p and s round q cross, on the given side. */
function cross(p: Point, r: number, q: Point, s: number, side: 1 | -1): Point | null {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (d > r + s || d < Math.abs(r - s)) return null;
  const x = (d * d + r * r - s * s) / (2 * d);
  const y = side * Math.sqrt(Math.max(0, r * r - x * x));
  const [u, v] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  return [p[0] + u * x - v * y, p[1] + v * x + u * y];
}

/**
 * How far the slotted wheel's centre sits from the pinned one's, over the pin's radius: 1.1 mm
 * and 9.6 mm in the original.
 */
export const SLOT = 1.1 / 9.6;
export const PIN_AT = 15;
/** Both of the Moon's small wheels sit this far from the turntable's centre... */
const OUT = gap('e5', 'k1');
/** ...so the slotted one is further round, in degrees, by enough to leave the right offset. */
const ROUND = (360 / Math.PI) * Math.asin((SLOT * PIN_AT) / (2 * OUT));

/** Places every shaft. Null if the plan can't be built. */
export function places(plan: Plan): Record<string, Point> | null {
  const b: Point = [0, 0];
  const e: Point = [gap('e1', 'b3'), 0];
  const c = from(b, gap('b2', 'c1'), plan.c);
  const l = from(b, gap('b2', 'l1'), plan.l);
  const d = cross(c, gap('c2', 'd1'), e, gap('d2', 'e2'), plan.d);
  const m = cross(l, gap('l2', 'm1'), e, gap('m3', 'e3'), plan.m);
  if (!d || !m) return null;
  const n = from(m, gap('m2', 'n1'), plan.n);
  const f = from(e, gap('e4', 'f1'), plan.f);
  return {
    a: from(b, gap('a1', 'b1'), plan.a),
    b,
    c,
    d,
    eIn: e,
    table: e,
    k1: [OUT, 0],
    k2: from([0, 0], OUT, ROUND),
    eOut: e,
    moon: b,
    l,
    m,
    n,
    o: from(n, gap('n2', 'o1'), plan.o),
    f,
    g: from(f, gap('f2', 'g1'), plan.g),
  };
}

/** Shafts that reach up to a hand above everything else. */
const TALL = ['b', 'n', 'o', 'g', 'a'];
const SHAFT = 2;

/** The least room between any two things that mustn't touch. Negative if something does. */
export function clearance(at: Record<string, Point>): number {
  const still = NAMES.filter((x) => x !== 'k1' && x !== 'k2');
  const meshed = new Set(MESHES.flatMap(([p, q]) => [`${p} ${q}`, `${q} ${p}`]));
  let least = Infinity;
  const e = at.table!;
  for (const x of still) {
    for (const p of ARBORS[x]!) {
      const [teeth, layer] = WHEELS[p];
      const r = tipRadius(teeth);
      for (const y of still) {
        if (y === x) continue;
        const d = Math.hypot(at[x]![0] - at[y]![0], at[x]![1] - at[y]![1]);
        if (d < 1e-9) continue;
        const layers = ARBORS[y]!.map((q) => WHEELS[q][1]);
        const high = TALL.includes(y) ? 99 : Math.max(...layers);
        if (layer >= Math.min(...layers) && layer <= high) least = Math.min(least, d - r - SHAFT);
        for (const q of ARBORS[y]!) {
          if (WHEELS[q][1] !== layer || meshed.has(`${p} ${q}`)) continue;
          least = Math.min(least, d - r - tipRadius(WHEELS[q][0]));
        }
      }
      // The Moon's little wheels sweep a circle round e on layers 2 and 3.
      if ((layer === 2 || layer === 3) && !['eIn', 'eOut'].includes(x)) {
        const d = Math.hypot(at[x]![0] - e[0], at[x]![1] - e[1]);
        least = Math.min(least, d - r - 50 - tipRadius(50));
      }
    }
    // So does any shaft that passes through those layers.
    if (['eIn', 'eOut', 'table'].includes(x)) continue;
    const layers = ARBORS[x]!.map((q) => WHEELS[q][1]);
    if (Math.min(...layers) <= 3 && (TALL.includes(x) || Math.max(...layers) >= 2)) {
      const d = Math.hypot(at[x]![0] - e[0], at[x]![1] - e[1]);
      least = Math.min(least, d - SHAFT - 50 - tipRadius(50));
    }
  }
  return least;
}

/** The whole machine, with any tooth count you like for the lost wheel d2. */
export function antikythera(d2: number): { machine: Machine; wheels: readonly WheelName[] } {
  const at = places(PLAN)!;
  const wheels = Object.keys(WHEELS) as WheelName[];
  // From one point on a circle to another, the way is square to the radius halfway between.
  const direction = ((90 + ROUND / 2) * Math.PI) / 180;
  const index = (w: WheelName): number => wheels.indexOf(w);
  const machine: Machine = {
    arbors: NAMES.map((name) => ({
      name,
      x: at[name]![0],
      y: at[name]![1],
      carrier: name === 'k1' || name === 'k2' ? arborIndex('table') : undefined,
    })),
    wheels: wheels.map((w) => {
      const teeth = w === 'd2' ? d2 : WHEELS[w][0];
      return {
        arbor: NAMES.findIndex((n) => ARBORS[n]!.includes(w)),
        teeth,
        layer: WHEELS[w][1],
        module: w === 'd2' ? WHEELS.d2[0] / d2 : undefined,
      };
    }),
    meshes: MESHES.map(([p, q]) => [index(p), index(q)]),
    slots: [{ from: arborIndex('k1'), to: arborIndex('k2'), offset: SLOT, direction }],
    input: arborIndex('b'),
  };
  return { machine, wheels };
}
