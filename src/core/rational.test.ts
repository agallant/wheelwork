import { describe, expect, it } from 'vitest';
import { add, div, eq, mul, rat, sub, toNumber, toString } from './rational';

describe('rational', () => {
  it('keeps fractions in lowest terms with a positive denominator', () => {
    expect(toString(rat(6, -4))).toBe('-3/2');
    expect(toString(rat(0, 7))).toBe('0');
    expect(eq(rat(50, 100), rat(1, 2))).toBe(true);
    expect(() => rat(1, 0)).toThrow(RangeError);
  });

  it('does exact arithmetic', () => {
    expect(toString(add(rat(1, 10), rat(2, 10)))).toBe('3/10');
    expect(toString(sub(rat(1, 3), rat(1, 2)))).toBe('-1/6');
    expect(toString(mul(rat(64, 38), rat(48, 24)))).toBe('64/19');
    expect(toString(div(rat(1, 2), rat(-1, 4)))).toBe('-2');
  });

  it('converts numbers too long for a double', () => {
    expect(toNumber(rat(3n ** 900n, 2n * 3n ** 900n + 1n))).toBeCloseTo(0.5, 12);
  });

  it('converts a fraction when only one part is too long', () => {
    const [short, long] = [2n ** 1000n, 2n ** 1100n + 1n];
    expect(toNumber(rat(short, long)) * 2 ** 100).toBeCloseTo(1, 12);
    expect(toNumber(rat(-long, short)) / 2 ** 100).toBeCloseTo(-1, 12);
    expect(toNumber(rat(2n ** 3000n))).toBe(Infinity);
    expect(toNumber(rat(1n, 2n ** 3000n))).toBe(0);
  });
});
