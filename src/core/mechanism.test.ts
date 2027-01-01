import { describe, expect, it } from 'vitest';
import { averageRates, makePoser, solve, speedOf, type Machine } from './mechanism';
import { toNumber, toString } from './rational';

const at = (x: number, y = 0) => ({ x, y });

describe('plain trains', () => {
  it('works out a clock’s motion work: the hour hand turns once for twelve', () => {
    const m: Machine = {
      arbors: [at(0), at(20), at(0)],
      wheels: [
        { arbor: 0, teeth: 10, layer: 0 },
        { arbor: 1, teeth: 30, layer: 0 },
        { arbor: 1, teeth: 8, layer: 1 },
        { arbor: 2, teeth: 32, layer: 1 },
      ],
      meshes: [
        [0, 1],
        [2, 3],
      ],
      input: 0,
    };
    expect(toString(speedOf(m, 2)!)).toBe('1/12');
  });

  it('spots a jammed loop and a loose arbor', () => {
    const triangle: Machine = {
      arbors: [at(0), at(10), at(5, 9)],
      wheels: [0, 1, 2].map((arbor) => ({ arbor, teeth: 10, layer: 0 })),
      meshes: [
        [0, 1],
        [1, 2],
        [2, 0],
      ],
      input: 0,
    };
    expect(solve(triangle)).toMatchObject({ ok: false, reason: 'jammed' });
    const loose: Machine = { ...triangle, meshes: [[0, 1]] };
    expect(solve(loose)).toEqual({ ok: false, reason: 'loose', arbor: 2 });
  });
});

describe('epicyclic gearing', () => {
  // James Ferguson's mechanical paradox (1751): three wheels driven by the same pinion on an arm
  // around a fixed wheel. One creeps forwards, one stands still, one creeps backwards.
  const paradox = (teeth: number): Machine => ({
    arbors: [
      { ...at(0), name: 'arm' },
      { ...at(0), fixed: true },
      { ...at(20), carrier: 0 },
      { ...at(40), carrier: 0 },
    ],
    wheels: [
      { arbor: 1, teeth: 100, layer: 0 },
      { arbor: 2, teeth: 20, layer: 0 },
      { arbor: 3, teeth, layer: 0 },
    ],
    meshes: [
      [0, 1],
      [1, 2],
    ],
    input: 0,
  });

  it.each([
    [101, '1/101'],
    [100, '0'],
    [99, '-1/99'],
  ])('a wheel of %i teeth turns %s', (teeth, speed) => {
    expect(toString(speedOf(paradox(teeth), 3)!)).toBe(speed);
  });

  it('handles a ring gear: a sun and planet inside a fixed ring', () => {
    const m: Machine = {
      arbors: [at(0), at(0), { ...at(0), fixed: true }, { ...at(20), carrier: 1 }],
      wheels: [
        { arbor: 0, teeth: 20, layer: 0 },
        { arbor: 3, teeth: 20, layer: 0 },
        { arbor: 2, teeth: 60, layer: 0, ring: true },
      ],
      meshes: [
        [0, 1],
        [1, 2],
      ],
      input: 0,
    };
    // The textbook result: 1 / (1 + ring/sun).
    expect(toString(speedOf(m, 1)!)).toBe('1/4');
  });
});

describe('arms that ride on arms', () => {
  it('gives the same answer whichever way round a mesh is written', () => {
    const m = (last: [number, number]): Machine => ({
      arbors: [
        at(0),
        { ...at(10), carrier: 0 },
        { ...at(10), carrier: 1 },
        { ...at(0), fixed: true },
      ],
      wheels: [3, 1, 1, 2].map((arbor, i) => ({ arbor, teeth: 10, layer: i >> 1 })),
      meshes: [[0, 1], last],
      input: 0,
    });
    for (const last of [
      [2, 3],
      [3, 2],
    ] as [number, number][]) {
      expect([0, 1, 2, 3].map((i) => toString(speedOf(m(last), i)!))).toEqual(['1', '2', '2', '0']);
    }
  });
});

describe('an arm that carries something at its own centre', () => {
  it('is ignored when choosing the arm a mesh turns on, because it moves nothing', () => {
    const speed = (mesh: [number, number]): string =>
      toString(
        speedOf(
          {
            arbors: [
              at(0),
              { ...at(0), carrier: 0, fixed: true },
              { ...at(0), carrier: 1, fixed: true },
              { ...at(20), carrier: 0 },
            ],
            wheels: [2, 3].map((arbor) => ({ arbor, teeth: 20, layer: 0 })),
            meshes: [mesh],
            input: 0,
          },
          3,
        )!,
      );
    expect([speed([0, 1]), speed([1, 0])]).toEqual(['2', '2']);
  });
});

describe('meshing wheels on two different arms', () => {
  const planet = { ...at(20), carrier: 3 };
  const base = (arbors: Machine['arbors'], mesh: [number, number]): Machine => ({
    arbors,
    wheels: [2, 4].map((arbor) => ({ arbor, teeth: 20, layer: 0 })),
    meshes: [mesh],
    input: 3,
  });
  const both = (arbors: Machine['arbors']): string[] =>
    (
      [
        [0, 1],
        [1, 0],
      ] as [number, number][]
    ).map((x) => toString(speedOf(base(arbors, x), 4)!));

  it('ignores an arm that’s bolted down', () => {
    const arbors = [
      { ...at(0), fixed: true },
      { ...at(-10), fixed: true },
      { ...at(10), carrier: 1, fixed: true },
      { ...at(0), carrier: 0 },
      planet,
    ];
    expect(both(arbors)).toEqual(['2', '2']);
  });

  it('uses the arm that’s centred on the other wheel', () => {
    // Arbor 1 isn't bolted down, but it meshes with a wheel that is, and that holds it still.
    const m = (mesh: [number, number]): Machine => ({
      arbors: [
        { ...at(-30), fixed: true },
        at(-10),
        { ...at(10), carrier: 1, fixed: true },
        at(0),
        planet,
      ],
      wheels: [
        { arbor: 2, teeth: 20, layer: 0 },
        { arbor: 4, teeth: 20, layer: 0 },
        { arbor: 0, teeth: 20, layer: 1 },
        { arbor: 1, teeth: 20, layer: 1 },
      ],
      meshes: [mesh, [2, 3]],
      input: 3,
    });
    expect([toString(speedOf(m([0, 1]), 4)!), toString(speedOf(m([1, 0]), 4)!)]).toEqual([
      '2',
      '2',
    ]);
  });
});

describe('a closed loop of wheels', () => {
  // Four equal wheels on a rhombus. Only some shapes let all four meshes line up.
  const loop = (angle: number): Machine => {
    const [x, y] = [20 * Math.cos(angle), 20 * Math.sin(angle)];
    return {
      arbors: [at(0), at(20), at(20 + x, y), at(x, y)],
      wheels: [0, 1, 2, 3].map((arbor) => ({ arbor, teeth: 20, layer: 0 })),
      meshes: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ],
      input: 0,
    };
  };
  const clashes = (m: Machine): number => {
    const s = solve(m);
    if (!s.ok) throw new Error(s.reason);
    return makePoser(m, s.rates).clashes.length;
  };

  it('says so when the teeth can’t all interlock', () => {
    expect(clashes(loop(Math.PI / 2))).toBe(0);
    expect(clashes(loop(Math.PI / 2 + Math.PI / 80))).toBe(1);
  });
});

describe('pin and slot', () => {
  const coupled = (offset: number, direction: number): Machine => ({
    arbors: [at(0), at(offset)],
    wheels: [],
    meshes: [],
    slots: [{ from: 0, to: 1, offset, direction }],
    input: 0,
  });

  it('keeps the same average speed but runs fast in one direction and slow in the other', () => {
    const m = coupled(0.2, 1);
    const s = solve(m);
    if (!s.ok) throw new Error(s.reason);
    const poser = makePoser(m, s.rates);
    const out = new Float64Array(2);
    const angle = (turns: number): number => {
      poser.angles(turns, out);
      return out[1]!;
    };
    expect(angle(7.3) - angle(0.3)).toBeCloseTo(14 * Math.PI, 9);
    const speedAt = (rad: number): number => {
      const t = rad / (2 * Math.PI);
      return (angle(t + 1e-6) - angle(t - 1e-6)) / (4e-6 * Math.PI);
    };
    expect(speedAt(1)).toBeCloseTo(1 / 0.8, 4);
    expect(speedAt(1 + Math.PI)).toBeCloseTo(1 / 1.2, 4);
  });

  const turned = (m: Machine, turns: number): Float64Array => {
    const s = solve(m);
    if (!s.ok) throw new Error(s.reason);
    const out = new Float64Array(m.arbors.length);
    makePoser(m, s.rates).angles(turns, out);
    return out;
  };

  it('treats a slot with no offset as a plain coupling', () => {
    const m: Machine = {
      arbors: [{ ...at(0), set: 0.5 }, at(10), at(0)],
      wheels: [0, 1, 1, 2].map((arbor, i) => ({ arbor, teeth: 10, layer: i >> 1 })),
      meshes: [
        [0, 1],
        [2, 3],
      ],
      slots: [{ from: 0, to: 2, offset: 0, direction: 0 }],
      input: 0,
    };
    // The train and the coupling agree, so nothing jams.
    expect(averageRates(m)!.map(toString)).toEqual(['1', '-1', '1']);
    const out = turned(m, 0.2);
    expect(out[2]).toBeCloseTo(out[0]!, 12);
  });

  it('doesn’t mind what order the slots are listed in', () => {
    const slots = [
      { from: 0, to: 1, offset: 0.2, direction: 0 },
      { from: 1, to: 2, offset: 0.2, direction: 0 },
    ];
    const m: Machine = { arbors: [at(0), at(0), at(0)], wheels: [], meshes: [], slots, input: 0 };
    const back: Machine = { ...m, slots: [...slots].reverse() };
    expect(turned(back, 0.125)).toEqual(turned(m, 0.125));
    expect(turned(m, 0.125)[2]).toBeCloseTo(1.130582, 5);
    expect(averageRates(back)!.map(toString)).toEqual(['1', '1', '1']);
  });

  it('jams when slots drive each other in a ring', () => {
    const slots = [
      { from: 2, to: 1, offset: 0.2, direction: 0 },
      { from: 1, to: 2, offset: 0.2, direction: 0 },
    ];
    const m: Machine = { arbors: [at(0), at(0), at(0)], wheels: [], meshes: [], slots, input: 0 };
    expect(solve(m)).toMatchObject({ ok: false, reason: 'jammed' });
  });

  it('refuses a slot that would rock instead of turning', () => {
    expect(() => solve(coupled(2, 0))).toThrow(RangeError);
  });
});

describe('teeth stay in mesh while the machine runs', () => {
  it('on a riding arbor as well as a fixed one', () => {
    const m: Machine = {
      arbors: [
        at(0),
        { ...at(0), fixed: true },
        { ...at(35), carrier: 0 },
        { ...at(35, 27), carrier: 0 },
      ],
      wheels: [
        { arbor: 1, teeth: 40, layer: 0 },
        { arbor: 2, teeth: 30, layer: 0 },
        { arbor: 3, teeth: 24, layer: 0 },
      ],
      meshes: [
        [0, 1],
        [1, 2],
      ],
      input: 0,
    };
    const s = solve(m);
    if (!s.ok) throw new Error(s.reason);
    expect(toNumber(s.rates[3]![0]!)).toBeCloseTo(1 - 40 / 24, 12);
    const poser = makePoser(m, s.rates);
    const ang = new Float64Array(4);
    const pos = new Float64Array(8);
    for (const turns of [0, 0.013, 0.37, 5.21]) {
      poser.angles(turns, ang);
      poser.positions(ang, pos);
      for (const [i, j] of m.meshes) {
        const [a, b] = [m.wheels[i]!, m.wheels[j]!];
        const bearing = Math.atan2(
          pos[b.arbor * 2 + 1]! - pos[a.arbor * 2 + 1]!,
          pos[b.arbor * 2]! - pos[a.arbor * 2]!,
        );
        const u = ((bearing - ang[a.arbor]! - poser.phases[i]!) * a.teeth) / (2 * Math.PI);
        const v =
          ((bearing + Math.PI - ang[b.arbor]! - poser.phases[j]!) * b.teeth) / (2 * Math.PI);
        // A tooth on one side always faces a gap on the other.
        expect(Math.cos(2 * Math.PI * (u + v))).toBeCloseTo(-1, 6);
      }
    }
  });
});
