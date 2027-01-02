import { describe, expect, it } from 'vitest';
import { makePoser, solve } from '../core/mechanism';
import { mulberry32 } from '../core/random';
import { toNumber, toString } from '../core/rational';
import {
  addMesh,
  addWheel,
  arborOf,
  arborRoom,
  collisions,
  emptyBench,
  inspect,
  positions,
  rateOf,
  removeArbor,
  removeWheel,
  ROOT,
  setHand,
  setTeeth,
  settle,
  tidy,
  toMachine,
  totalTeeth,
  trainTo,
  type Bench,
} from './bench';
import { judge, unevenError, type Job } from './score';

/** 12 drives 48; on the same arbor, 15 drives 45. */
const twoStage = () => {
  let b = addMesh(emptyBench(12), ROOT, 0, 48);
  b = addWheel(b, 1, 15);
  return addMesh(b, 1, 1, 45);
};

describe('building', () => {
  it('places meshing wheels at exactly the right distance, with nothing touching', () => {
    const b = twoStage();
    const pos = positions(b);
    const dist = (i: number, j: number): number =>
      Math.hypot(pos.get(i)![0] - pos.get(j)![0], pos.get(i)![1] - pos.get(j)![1]);
    expect(dist(0, 1)).toBeCloseTo(30, 9);
    expect(dist(1, 2)).toBeCloseTo(30, 9);
    expect(collisions(b)).toEqual([]);
    expect(totalTeeth(b)).toBe(120);
    expect(trainTo(b, 2)).toEqual([
      [12, 48],
      [15, 45],
    ]);
  });

  it('moves neighbours aside when a wheel grows', () => {
    const b = setTeeth(twoStage(), 2, 1, 96);
    expect(collisions(b)).toEqual([]);
  });

  it('reports a clash it cannot avoid, and lets a wheel pass over a short arbor', () => {
    let b = emptyBench(20);
    for (let i = 0; i < 8; i++) b = addMesh(b, ROOT, 0, 30);
    expect(collisions(b).length).toBeGreaterThan(0);
    // A big wheel on layer 1 covers the low arbor 1 without hitting it.
    let c = addMesh(emptyBench(12), ROOT, 0, 12);
    c = addWheel(c, ROOT, 12);
    c = addMesh(c, ROOT, 1, 60);
    c = settle(c, 2, arborOf(c, 1)!.bearing);
    expect(collisions(c)).toEqual([]);
  });

  it('tidies a tangle, but never swaps a clear layout for one that clashes', () => {
    // Ten wheels packed evenly round a big one, which no random order finds again.
    const full: Bench = {
      ...emptyBench(36),
      arbors: Array.from({ length: 11 }, (_, i) =>
        i
          ? {
              id: i,
              from: { arbor: ROOT, layer: 0 },
              bearing: (i * Math.PI) / 5,
              wheels: [{ layer: 0, teeth: 12 }],
            }
          : emptyBench(36).arbors[0]!,
      ),
      nextId: 11,
    };
    expect(collisions(full)).toEqual([]);
    expect(collisions(tidy(full))).toEqual([]);
    const tangle = addMesh(addMesh(emptyBench(20), ROOT, 0, 40), ROOT, 0, 40);
    tangle.arbors[2] = { ...tangle.arbors[2]!, bearing: tangle.arbors[1]!.bearing };
    expect(collisions(tangle).length).toBeGreaterThan(0);
    expect(collisions(tidy(tangle))).toEqual([]);
  });

  it('finds a clear place to swing an arbor to whenever there is one', () => {
    const random = mulberry32(5);
    const counts = { clear: 0, stuck: 0 };
    for (let k = 0; k < 60; k++) {
      let b = addWheel(emptyBench(16), ROOT, 30);
      for (let i = 1; i < 7; i++) {
        const from = b.arbors[Math.floor(random() * b.arbors.length)]!;
        const { layer } = from.wheels.at(-1)!;
        b = addMesh(b, from.id, layer, 20 + Math.floor(random() * 50));
        b = addWheel(b, b.nextId - 1, 12 + Math.floor(random() * 30));
      }
      const tangled = {
        ...b,
        arbors: b.arbors.map((a) => ({ ...a, bearing: random() * 6 })),
      };
      const clear = Array.from({ length: 97 }, (_, i) => {
        const swing = ((i - 48) * 2 * Math.PI) / 96;
        const arbors = tangled.arbors.map((a) =>
          a.id === 1 ? { ...a, bearing: a.bearing + swing } : a,
        );
        return collisions({ ...tangled, arbors }).length === 0;
      }).some(Boolean);
      expect(collisions(settle(tangled, 1)).length === 0).toBe(clear);
      counts[clear ? 'clear' : 'stuck']++;
    }
    expect(Math.min(counts.clear, counts.stuck)).toBeGreaterThan(5);
  });

  it('removes what a removed wheel was driving, and its hands', () => {
    const b = setHand(twoStage(), 'x', 2);
    expect(removeWheel(b, 1, 1).arbors.map((a) => a.id)).toEqual([0, 1]);
    expect(removeWheel(b, 1, 1).hands).toEqual({});
    expect(removeArbor(b, 1).arbors.map((a) => a.id)).toEqual([0]);
    expect(removeArbor(b, ROOT).arbors).toEqual([{ id: 0, from: null, bearing: 0, wheels: [] }]);
  });

  it('never changes the bench it was given', () => {
    const b = twoStage();
    const before = JSON.stringify(b);
    addWheel(b, 2, 20);
    setTeeth(b, 1, 0, 64);
    removeWheel(b, 1, 0);
    setHand(b, 'x', 1);
    expect(JSON.stringify(b)).toBe(before);
  });
});

describe('room for real arbors', () => {
  it('is what the smallest wheel can hold when nothing else is close', () => {
    expect(arborRoom(addMesh(emptyBench(12), ROOT, 0, 48))).toBeCloseTo(9.5, 9);
  });

  it('measures the gap between a shaft and the wheels that pass it', () => {
    // The big wheel on the first arbor turns past the drive's shaft, if that reaches so high.
    let b = addMesh(emptyBench(20), ROOT, 0, 40);
    b = addWheel(b, 1, 50);
    expect(arborRoom(b)).toBeCloseTo(17.5, 9);
    b = addWheel(b, ROOT, 11);
    expect(arborRoom(b)).toBeCloseTo(2 * (30 - 26), 9);
  });

  it('counts a hung arbor from above, so it can share a place with a standing one', () => {
    // Four wheels of 20, folded so the last arbor sits almost over the drive.
    let b = addMesh(emptyBench(20), ROOT, 0, 20);
    b = addWheel(b, 1, 20);
    b = addMesh(b, 1, 1, 20);
    const first = b.arbors[1]!;
    b = {
      ...b,
      arbors: b.arbors.map((a, i) =>
        i === 2 ? { ...a, bearing: first.bearing + Math.PI - 0.2 } : a,
      ),
    };
    const { clashes, support } = inspect(b);
    expect(clashes).toEqual([]);
    expect(support.get(b.arbors[2]!.id)).toBe('above');
    expect(arborRoom(b)).toBeCloseTo(17.5, 9);
  });
});

describe('speeds', () => {
  it('agree with the general mechanism solver, on a fixed frame and on an arm', () => {
    for (const arm of [false, true]) {
      const b = twoStage();
      const { machine, index } = toMachine(b, arm);
      const s = solve(machine);
      if (!s.ok) throw new Error(s.reason);
      for (const a of b.arbors) {
        if (arm && a.id === ROOT) continue;
        expect(toString(rateOf(b, a.id, arm))).toBe(toString(s.rates[index.get(a.id)!]![0]!));
      }
    }
    expect(toNumber(rateOf(twoStage(), 2, true))).toBeCloseTo(1 - 1 / 12, 12);
  });

  it('gives a slotted hand its own arbor, a little off centre', () => {
    const b = setHand(twoStage(), 'x', 2, { offset: 0.2, direction: 90 });
    const { machine, index, hands } = toMachine(b);
    const s = solve(machine);
    if (!s.ok) throw new Error(s.reason);
    const out = new Float64Array(machine.arbors.length);
    makePoser(machine, s.rates).angles(12 * 5, out);
    expect(out[hands.get('x')!]! - out[index.get(2)!]!).toBeCloseTo(Math.atan2(-0.2, 1), 9);
  });
});

describe('judging', () => {
  const job: Job = {
    drivePeriod: 1,
    goals: [
      {
        id: 'x',
        label: '',
        period: 12.01,
        direction: 'same',
        tolerance: 1,
        unit: 'days',
        perTurn: 12.01,
      },
    ],
    stars: [
      { kind: 'years', years: 3 },
      { kind: 'years', years: 5 },
      { kind: 'teeth', max: 120 },
    ],
  };

  it('counts the years until the hand is out by the tolerance', () => {
    const r = judge(job, setHand(twoStage(), 'x', 2));
    // The hand turns in 12 days and not 12.01, so it gains a day every 1201 days or so.
    expect(r.years).toBeCloseTo(1200 / 365.25, 2);
    expect(r.goals[0]!.drift).toBeGreaterThan(0);
    expect(r.stars).toEqual([true, false, true]);
  });

  it('pays nothing for a hand that turns backwards or is missing', () => {
    expect(judge(job, twoStage()).goals[0]!.status).toBe('no-hand');
    const back = judge(job, setHand(twoStage(), 'x', 1));
    expect(back.goals[0]!.status).toBe('wrong-way');
    expect(back.stars).toEqual([false, false, false]);
  });

  it('a slot of twice the eccentricity removes nearly all the unevenness', () => {
    const goal = { ...job.goals[0]!, uneven: { eccentricity: 0.0934, perihelion: 336 } };
    const worst = (offset: number): number =>
      360 * Math.max(...unevenError(goal, { offset, direction: 336 }).map(Math.abs));
    expect(worst(0)).toBeGreaterThan(10);
    expect(worst(0.1868)).toBeLessThan(0.5);
  });
});
