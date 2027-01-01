import { describe, expect, it } from 'vitest';
import {
  bestFractions,
  brocotMove,
  brocotNext,
  brocotStart,
  closestTrain,
  primeFactors,
  shortlist,
  thriftiestTrain,
} from './approx';

const LUNATIONS_PER_YEAR = 365.24219 / 29.530588861;
const range = (a: number, b: number): number[] =>
  Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('Stern-Brocot search', () => {
  it('finds the famous fractions', () => {
    const pi = bestFractions(Math.PI, 400).map((f) => `${f.n}/${f.d}`);
    expect(pi).toContain('22/7');
    expect(pi).toContain('355/113');
    // Meton of Athens: 235 moons in 19 years.
    expect(bestFractions(LUNATIONS_PER_YEAR, 300)).toContainEqual({ n: 235, d: 19 });
  });

  it('always keeps the target between its two bounds', () => {
    let s = brocotStart();
    for (let i = 0; i < 40; i++) {
      expect(s.lo.n).toBeLessThanOrEqual(LUNATIONS_PER_YEAR * s.lo.d);
      expect(s.hi.n).toBeGreaterThanOrEqual(LUNATIONS_PER_YEAR * s.hi.d);
      s = brocotNext(s, brocotMove(s, LUNATIONS_PER_YEAR)!);
    }
  });

  it('shortens a very long ladder without losing the closest or the easiest to make', () => {
    // Ratios this near to one take thousands of tiny steps.
    const target = 1 + 1 / 25772;
    const all = bestFractions(target, 400000);
    expect(all.length).toBeGreaterThan(5000);
    const few = shortlist(all, target);
    expect(few.length).toBeLessThanOrEqual(60);
    expect(few.length).toBeGreaterThan(20);
    expect(few.at(-1)).toEqual(all.at(-1));
    const gaps = few.map((f) => Math.abs(f.n / f.d - target));
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
    const short = bestFractions(Math.PI, 400);
    expect(shortlist(short, Math.PI)).toEqual(short);
  });

  it('stops on an exact answer', () => {
    expect(bestFractions(0.75, 1000).at(-1)).toEqual({ n: 3, d: 4 });
  });
});

describe('trains', () => {
  it('factorises', () => {
    expect(primeFactors(360)).toEqual([2, 2, 2, 3, 3, 5]);
    expect(primeFactors(223)).toEqual([223]);
  });

  it('matches a brute-force search', () => {
    const counts = range(12, 30);
    const target = 0.6180339887;
    let err = Infinity;
    for (const a of counts)
      for (const b of counts)
        for (const c of counts)
          for (const d of counts) err = Math.min(err, Math.abs((a * c) / (b * d) - target));
    expect(Math.abs(closestTrain(target, counts, 2)!.ratio - target)).toBeCloseTo(err, 14);
  });

  it('finds the thriftiest train inside a tolerance', () => {
    const t = thriftiestTrain(1 / 12, 1e-9, range(10, 96), 2)!;
    expect(t.ratio).toBeCloseTo(1 / 12, 12);
    // 10/30 then 10/40: no cheaper split exists with leaves of ten or more.
    expect(t.teeth).toBe(90);
    expect(thriftiestTrain(1 / 12, 1e-9, range(10, 96), 1)).toBeNull();
  });

  it('finds an exact train even with no tolerance', () => {
    expect(thriftiestTrain(10 / 77, 0, [10, 77], 1)?.teeth).toBe(87);
  });
});
