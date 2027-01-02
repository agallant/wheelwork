import { describe, expect, it } from 'vitest';
import { layOut, toStl, toSvg, wheelOutline, wheelSolid, type Cutting } from './fabricate';
import { tipRadius } from './gear';

const cutting: Cutting = { module: 2, bore: 5, kerf: 0.2, thickness: 4 };
const plan = {
  wheels: [12, 60, 12, 45, 127],
  arbors: [
    { x: 0, y: 0, reach: 7, label: 'Drive', hung: false },
    { x: 36, y: 0, reach: 31, label: '1', hung: false },
  ],
};

describe('files for making a machine', () => {
  it('prints watertight wheels of the right volume', () => {
    for (const teeth of [6, 12, 60, 127]) {
      const s = wheelSolid(teeth, cutting);
      const edges = new Map<string, number>();
      const key = (i: number): string =>
        [s[i]!, s[i + 1]!, s[i + 2]!]
          .map((v) => v.toFixed(5).replace('-0.00000', '0.00000'))
          .join();
      let volume = 0;
      for (let t = 0; t < s.length; t += 9) {
        const [a, b, c] = [t, t + 3, t + 6];
        const u = [0, 1, 2].map((k) => s[b + k]! - s[a + k]!);
        const v = [0, 1, 2].map((k) => s[c + k]! - s[a + k]!);
        const up = u[0]! * v[1]! - u[1]! * v[0]!;
        const area = Math.hypot(up, u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!);
        expect(area).toBeGreaterThan(1e-6);
        // The top faces all face up and the bottom ones down, so none of them fold over.
        const z = s[a + 2]! + s[b + 2]! + s[c + 2]!;
        if (z === 0) expect(up).toBeLessThan(0);
        if (z === 3 * cutting.thickness) expect(up).toBeGreaterThan(0);
        for (const [p, q] of [
          [a, b],
          [b, c],
          [c, a],
        ] as const) {
          const e = `${key(p)}>${key(q)}`;
          edges.set(e, (edges.get(e) ?? 0) + 1);
        }
        volume +=
          (s[a]! * (s[b + 1]! * s[c + 2]! - s[b + 2]! * s[c + 1]!) -
            s[a + 1]! * (s[b]! * s[c + 2]! - s[b + 2]! * s[c]!) +
            s[a + 2]! * (s[b]! * s[c + 1]! - s[b + 1]! * s[c]!)) /
          6;
      }
      // Every edge is shared with exactly one neighbour, which runs along it the other way.
      for (const [e, n] of edges) {
        const [p, q] = e.split('>');
        expect(n).toBe(1);
        expect(edges.get(`${q}>${p}`)).toBe(1);
      }
      const disc = Math.PI * (teeth ** 2 - 2.5 ** 2) * 4;
      expect(volume / disc).toBeGreaterThan(0.75);
      expect(volume / disc).toBeLessThan(1.15);
    }
  });

  it('writes an STL of the length its header promises', () => {
    const b = toStl(plan, cutting);
    expect(b.byteLength).toBe(84 + new DataView(b).getUint32(80, true) * 50);
  });

  it('sets wheels out without overlaps', () => {
    const { placed, width, height } = layOut(plan.wheels, 2);
    placed.forEach((p, i) => {
      const r = tipRadius(p.teeth) * 2;
      expect(Math.min(p.x, p.y, width - p.x, height - p.y)).toBeGreaterThan(r);
      for (const q of placed.slice(i + 1)) {
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(r + tipRadius(q.teeth) * 2);
      }
    });
  });

  it('cuts wheels a little big, so they’re right once the cutter has taken its share', () => {
    const reach = (pts: [number, number][]): number =>
      Math.max(...pts.map((p) => Math.hypot(...p)));
    const extra = reach(wheelOutline(40, 2, 0.1)) - reach(wheelOutline(40, 2));
    expect(extra).toBeGreaterThan(0.08);
    expect(extra).toBeLessThan(0.2);
  });

  it('draws the sheet at full size, with every hole', () => {
    const svg = toSvg(plan, cutting);
    expect(svg).toMatch(/width="\d+\.\d+mm"/);
    expect(svg.match(/<path/g)).toHaveLength(5);
    expect(svg.match(/<circle/g)).toHaveLength(7);
  });

  it('puts hung arbors in a second plate that lines up with the first', () => {
    const [drive, one] = plan.arbors;
    const svg = toSvg({ ...plan, arbors: [drive!, { ...one!, hung: true }] }, cutting);
    const plates = svg
      .split('<g>')
      .slice(1)
      .map((g) => {
        const n = (k: string): number => Number(new RegExp(`${k}="([\\d.]+)"`).exec(g)![1]);
        const [x, y] = [n(' x'), n(' y')];
        const holes = [...g.matchAll(/cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [
          Number(m[1]) - x,
          Number(m[2]) - y,
        ]);
        return { size: [n('width'), n('height')], holes, words: g };
      });
    expect(plates).toHaveLength(2);
    const [low, high] = plates as [(typeof plates)[0], (typeof plates)[0]];
    expect(low.words).toContain('Drive');
    expect(high.words).not.toContain('Drive');
    expect(high.size).toEqual(low.size);
    // The arbor first, then four posts in the same places on both.
    expect(low.holes).toHaveLength(5);
    expect(high.holes).toHaveLength(5);
    high.holes.slice(1).forEach((p, i) => {
      expect(p[0]).toBeCloseTo(low.holes[i + 1]![0]!, 2);
      expect(p[1]).toBeCloseTo(low.holes[i + 1]![1]!, 2);
    });
    expect(high.holes[0]![0]! - low.holes[0]![0]!).toBeCloseTo(72, 2);
    // No post stands where a wheel turns.
    const reach = [7 * 2, 31 * 2];
    for (const post of low.holes.slice(1)) {
      for (const [i, at] of [low.holes[0]!, high.holes[0]!].entries()) {
        const gap = Math.hypot(post[0]! - at[0]!, post[1]! - at[1]!);
        expect(gap).toBeGreaterThan(reach[i]! + cutting.bore / 2);
      }
    }
  });

  it('writes valid XML whatever the labels say', () => {
    const svg = toSvg(
      { wheels: [12], arbors: [{ x: 0, y: 0, reach: 7, label: 'In & <out>', hung: false }] },
      cutting,
    );
    expect(svg).toContain('>In &amp; &lt;out&gt;</text>');
  });

  it('leaves the plate out when there are no arbors', () => {
    const svg = toSvg({ wheels: [12], arbors: [] }, cutting);
    expect(svg).not.toMatch(/Infinity|NaN|<rect/);
    expect(svg.match(/<path/g)).toHaveLength(1);
  });
});
