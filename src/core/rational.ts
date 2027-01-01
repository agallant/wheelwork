/** Exact fractions. Gear trains are ratios of whole numbers, so nothing here ever rounds. */
export interface Rational {
  /** Numerator; carries the sign. */
  readonly n: bigint;
  /** Denominator; always positive, and coprime with n. */
  readonly d: bigint;
}

const gcd = (a: bigint, b: bigint): bigint => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
};

export function rat(n: bigint | number, d: bigint | number = 1n): Rational {
  let num = BigInt(n);
  let den = BigInt(d);
  if (den === 0n) throw new RangeError('fraction with a zero denominator');
  if (den < 0n) [num, den] = [-num, -den];
  const g = gcd(num, den) || 1n;
  return { n: num / g, d: den / g };
}

export const ZERO: Rational = { n: 0n, d: 1n };
export const ONE: Rational = { n: 1n, d: 1n };

export const add = (a: Rational, b: Rational): Rational => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rational, b: Rational): Rational => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rational, b: Rational): Rational => rat(a.n * b.n, a.d * b.d);
export const div = (a: Rational, b: Rational): Rational => rat(a.n * b.d, a.d * b.n);
export const neg = (a: Rational): Rational => ({ n: -a.n, d: a.d });
export const eq = (a: Rational, b: Rational): boolean => a.n === b.n && a.d === b.d;
export const isZero = (a: Rational): boolean => a.n === 0n;

export function toNumber(a: Rational): number {
  const [n, d] = [Number(a.n), Number(a.d)];
  if (Number.isFinite(n) && Number.isFinite(d)) return n / d;
  // At least one part is too long for a double, so divide the leading bits and scale afterwards.
  const size = a.n < 0n ? -a.n : a.n;
  const [cutN, cutD] = [excessBits(size), excessBits(a.d)];
  const ratio = Number(size >> BigInt(cutN)) / Number(a.d >> BigInt(cutD));
  // In two steps, because the scale alone can be out of range when the answer isn't.
  const half = Math.trunc((cutN - cutD) / 2);
  const value = ratio * 2 ** half * 2 ** (cutN - cutD - half);
  return a.n < 0n ? -value : value;
}

/** How many bits `x` has beyond the 64 that are plenty for a double. */
const excessBits = (x: bigint): number => Math.max(0, x.toString(2).length - 64);

export const toString = (a: Rational): string => (a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`);
