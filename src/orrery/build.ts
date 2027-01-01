/**
 * Assembles the grand orrery from the player's own trains.
 *
 * One drive arbor turns once a year and carries the first wheel of every train. Each train has a
 * storey to itself, and ends on a tube around the central axis. The tubes nest: Mercury's is the
 * innermost and the longest, Saturn's the outermost and the shortest, as in the orreries that
 * English makers built in the 1700s. The Moon's tube drives three equal wheels along the Earth's
 * arm, which hand its speed on unchanged while the arm swings round.
 */
import { tipRadius, rootRadius } from '../core/gear';
import type { Machine } from '../core/mechanism';
import { hashText, mulberry32 } from '../core/random';
import type { FittedTrain, OrreryBody } from '../game/progress';
import { moonLongitude, orbit, PERIOD, planetLongitude, type Planet } from '../sky/ephemeris';

/** From the innermost tube outwards, which is also from the bottom storey up. */
export const TUBES: readonly OrreryBody[] = [
  'mercury',
  'venus',
  'moon',
  'earth',
  'mars',
  'jupiter',
  'saturn',
];

/** Length of each planet's arm. The real distances would put Saturn in the next room. */
export const ARM: Record<Planet, number> = {
  mercury: 20,
  venus: 31,
  earth: 45,
  mars: 60,
  jupiter: 82,
  saturn: 108,
};
export const MOON_ORBIT = 7.5;

/** The frame comes with a plain Earth, one turn a year, until the player makes a better one. */
export const PLAIN_EARTH: FittedTrain = {
  pairs: [
    [30, 30],
    [30, 30],
  ],
  years: 0,
};

/** Distance from the drive arbor to the centre. */
export const SPAN = 62;
const DRIVE_SHAFT = 2.4;
const STUD = 1.6;
const AIR = 0.6;
export const tubeRadius = (i: number): number => 1.6 + i * 0.75;

interface Storey {
  /** Studs between the drive arbor and the centre. */
  studs: [number, number][];
  /** Gear module of each pair. */
  modules: number[];
}

type Pairs = readonly [number, number][];
type Point = [number, number];

const away = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Whether pair i's driven wheel is the same piece of brass as the next pair's driver. That's an
 * idler, and it means both pairs sit on one layer.
 */
const isIdler = (pairs: Pairs, i: number): boolean =>
  i + 1 < pairs.length && pairs[i]![1] === pairs[i + 1]![0];

/** The layer of each pair within its storey. */
export function pairLayers(pairs: Pairs): number[] {
  let layer = 0;
  return pairs.map((_, i) => {
    if (i && !isIdler(pairs, i - 1)) layer++;
    return layer;
  });
}

/** Checks that nothing in a storey touches anything it shouldn't. */
function fits(pairs: Pairs, s: Storey, end: Point, tube: number): boolean {
  const layers = pairLayers(pairs);
  const at: Point[] = [[SPAN, 0], ...s.studs, end];
  const last = at.length - 1;
  // Beside a very small pinion, the drive arbor is turned down to fit inside it.
  const drive = Math.min(DRIVE_SHAFT, rootRadius(pairs[0]![0]) * s.modules[0]! * 0.6);
  const wheels = pairs.flatMap(([a, b], i) => [
    { at: i, r: tipRadius(a) * s.modules[i]!, layer: layers[i]!, pair: i },
    { at: i + 1, r: tipRadius(b) * s.modules[i]!, layer: layers[i]!, pair: i },
  ]);
  // The last wheel has to be big enough to go round its tube.
  if (rootRadius(pairs.at(-1)![1]) * s.modules.at(-1)! < tube + AIR + away(end, [0, 0]))
    return false;
  for (const w of wheels) {
    for (let p = 0; p <= last; p++) {
      if (p === w.at) continue;
      const shaft = p === 0 ? drive : p === last ? tube : STUD;
      const centre: Point = p === last ? [0, 0] : at[p]!;
      if (away(at[w.at]!, centre) < w.r + shaft + AIR) return false;
    }
    for (const o of wheels) {
      if (o.at <= w.at || o.layer !== w.layer) continue;
      const meshing = o.pair === w.pair || (isIdler(pairs, w.pair) && Math.abs(o.at - w.at) === 1);
      if (!meshing && away(at[w.at]!, at[o.at]!) < w.r + o.r + AIR) return false;
    }
  }
  return true;
}

/** How far a storey sticks out from the middle of the machine. */
const sprawl = (pairs: Pairs, s: Storey): number =>
  Math.max(
    0,
    ...s.studs.map((p, i) => {
      const r = Math.max(
        tipRadius(pairs[i]![1]) * s.modules[i]!,
        tipRadius(pairs[i + 1]![0]) * s.modules[i + 1]!,
      );
      return Math.hypot(p[0] - SPAN / 2, p[1]) + r;
    }),
  );

/**
 * Finds places for a train's studs, and sizes for its teeth, so that it spans the gap between the
 * drive arbor and the centre. It's a search, but a seeded one: the same train always lands in the
 * same place.
 */
export function layStorey(pairs: Pairs, end: Point, tube: number, lean: number): Storey | null {
  const random = mulberry32(hashText(`${JSON.stringify(pairs)} ${tube}`));
  const n = pairs.length;
  const gap = away([SPAN, 0], end);
  if (n === 1) {
    const [a, b] = pairs[0]!;
    const s: Storey = { studs: [], modules: [(2 * gap) / (a + b)] };
    return fits(pairs, s, end, tube) ? s : null;
  }
  let best: Storey | null = null;
  let size = Infinity;
  for (let t = 0; t < 6000; t++) {
    const modules: number[] = [];
    for (let i = 0; i < n; i++) {
      modules.push(i && isIdler(pairs, i - 1) ? modules[i - 1]! : 0.3 + random() * random() * 2.2);
    }
    const reach = pairs.map(([a, b], i) => ((a + b) / 2) * modules[i]!);
    const studs: Point[] = [];
    let p: Point = [SPAN, 0];
    for (let i = 0; i < n - 2; i++) {
      const a = random() * Math.PI * 2;
      p = [p[0] + reach[i]! * Math.cos(a), p[1] + reach[i]! * Math.sin(a)];
      studs.push(p);
    }
    // The last stud is where two circles cross.
    const d = away(p, end);
    const [r1, r2] = [reach[n - 2]!, reach[n - 1]!];
    if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) continue;
    const along = (d * d + r1 * r1 - r2 * r2) / (2 * d);
    const up = Math.sqrt(Math.max(0, r1 * r1 - along * along)) * (lean * (t % 5 ? 1 : -1));
    const [ux, uy] = [(end[0] - p[0]) / d, (end[1] - p[1]) / d];
    studs.push([p[0] + ux * along + uy * up, p[1] + uy * along - ux * up]);
    const s: Storey = { studs, modules };
    const spread = sprawl(pairs, s);
    if (spread < size && fits(pairs, s, end, tube)) [best, size] = [s, spread];
  }
  return best;
}

export interface Fitting {
  body: OrreryBody;
  /** The arbor that carries this body's arm, or for the Moon the one it circles the Earth on. */
  arbor: number;
  /** The tube's place in the nest, and where it starts. */
  tube: number;
  tubeArbor: number;
  low: number;
  /** Top of this body's storey, where a pin and slot sits. */
  slotLayer: number | null;
  pinRadius: number;
}

export interface Orrery {
  machine: Machine;
  fittings: Fitting[];
  /** The first layer above all the trains. */
  deck: number;
  /** The layer kept for the wheels that carry the Moon's motion out to the Earth. */
  relay: number;
  /** Arbors that are studs, with the layers they span. */
  studs: { arbor: number; low: number; high: number }[];
  /** Bodies whose trains couldn't be made to fit. */
  left: OrreryBody[];
}

const RAD = Math.PI / 180;

/** Layers left between the top storey and the Moon's relay, for the arms of the outer planets. */
const RELAY_GAP = 4;

/** Teeth on each of the three wheels that carry the Moon's motion along the Earth's arm. */
const RELAY = 30;

/**
 * Builds the machine with every body set to where it really is on Julian date `epoch`. One turn
 * of the input is one sidereal year.
 */
export function buildOrrery(
  trains: Partial<Record<OrreryBody, FittedTrain>>,
  epoch: number,
): Orrery {
  const machine: Machine = {
    arbors: [{ name: 'drive', x: SPAN, y: 0 }],
    wheels: [],
    meshes: [],
    slots: [],
    input: 0,
  };
  const fittings: Fitting[] = [];
  const studs: Orrery['studs'] = [];
  const left: OrreryBody[] = [];
  let layer = 0;
  let earthArm = -1;
  let moonTube = -1;
  let moonSet: number | undefined;

  TUBES.forEach((body, tube) => {
    const radius = tubeRadius(tube);
    const pinRadius = radius + 7;
    const place = ({ pairs, slot: setting }: FittedTrain) => {
      // With no offset a slot is only a coupling.
      const slot = setting?.offset ? setting : undefined;
      const shift = slot ? slot.offset * pinRadius : 0;
      const direction = (slot?.direction ?? 0) * RAD;
      // The slotted tube is at the centre, and lies in this direction from the pin's arbor.
      const end: Point = [-shift * Math.cos(direction), -shift * Math.sin(direction)];
      const storey = layStorey(pairs, end, radius, tube % 2 ? 1 : -1);
      return storey && { pairs, slot, direction, end, storey };
    };
    const train = trains[body];
    let placed = train ? place(train) : null;
    if (train && !placed) left.push(body);
    // There's always an Earth, because the Moon rides on its arm.
    if (!placed && body === 'earth') placed = place(PLAIN_EARTH);
    if (!placed) return;
    const { pairs, slot, direction, end, storey } = placed;

    const layers = pairLayers(pairs);
    const depth = layers.at(-1)! + 1;
    const truth = body === 'moon' ? moonLongitude(epoch) : planetLongitude(body, epoch);
    // A plain arm is set to the planet itself. A slotted one is set to the planet's mean place,
    // and the pin and slot supply the difference.
    const mean = body === 'moon' || !slot ? truth : meanLongitude(body, epoch);

    let from = 0;
    let lastWheel = -1;
    let pinArbor = -1;
    pairs.forEach(([a, b], i) => {
      let driver = lastWheel;
      if (!i || !isIdler(pairs, i - 1)) {
        driver = machine.wheels.length;
        machine.wheels.push({
          arbor: from,
          teeth: a,
          layer: layer + layers[i]!,
          module: storey.modules[i],
        });
      }
      const final = i === pairs.length - 1;
      const [x, y] = final ? end : storey.studs[i]!;
      const to = machine.arbors.length;
      machine.arbors.push(final ? { name: body, x, y, set: mean * RAD } : { x, y });
      if (final) pinArbor = to;
      else studs.push({ arbor: to, low: layer + layers[i]!, high: layer + layers[i + 1]! });
      lastWheel = machine.wheels.length;
      machine.wheels.push({
        arbor: to,
        teeth: b,
        layer: layer + layers[i]!,
        module: storey.modules[i],
      });
      machine.meshes.push([driver, lastWheel]);
      from = to;
    });

    let arbor = pinArbor;
    if (slot) {
      arbor = machine.arbors.length;
      machine.arbors.push({ name: body, x: 0, y: 0 });
      machine.slots!.push({ from: pinArbor, to: arbor, offset: slot.offset, direction });
    }
    const top = layer + depth - 1;
    fittings.push({
      body,
      arbor,
      tube,
      tubeArbor: arbor,
      low: layer,
      slotLayer: slot ? top + 1 : null,
      pinRadius,
    });
    if (body === 'earth') earthArm = arbor;
    if (body === 'moon') {
      moonTube = arbor;
      // A pin and slot passes the setting on along with the motion.
      if (!slot) moonSet = mean * RAD;
    }
    layer += depth + (slot ? 1 : 0);
  });

  const relay = layer + RELAY_GAP;
  if (moonTube >= 0) {
    // Hand the Moon's speed along the Earth's arm: sun wheel, idler, and a wheel under the Earth.
    const scale = ARM.earth / (2 * RELAY);
    const idler = machine.arbors.length;
    machine.arbors.push({ x: ARM.earth / 2, y: 0, carrier: earthArm });
    machine.arbors.push({ name: 'moon', x: ARM.earth, y: 0, carrier: earthArm, set: moonSet });
    const w = machine.wheels.length;
    for (const arbor of [moonTube, idler, idler + 1]) {
      machine.wheels.push({ arbor, teeth: RELAY, layer: relay, module: scale });
    }
    machine.meshes.push([w, w + 1], [w + 1, w + 2]);
    fittings.find((f) => f.body === 'moon')!.arbor = idler + 1;
  }
  return { machine, fittings, deck: layer, relay, studs, left };
}

function meanLongitude(planet: Planet, jd: number): number {
  // The mean place is where a planet with the same period and a circular orbit would be. It
  // equals the true place at perihelion, and runs evenly from there.
  const { perihelion, eccentricity } = orbit(planet);
  const truth = planetLongitude(planet, jd);
  const nu = (truth - perihelion) * RAD;
  const E =
    2 *
    Math.atan2(
      Math.sqrt(1 - eccentricity) * Math.sin(nu / 2),
      Math.sqrt(1 + eccentricity) * Math.cos(nu / 2),
    );
  return perihelion + (E - eccentricity * Math.sin(E)) / RAD;
}

/** Turns of the input between two Julian dates. */
export const turnsBetween = (from: number, to: number): number => (to - from) / PERIOD.siderealYear;
