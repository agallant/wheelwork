/**
 * Finding wheels for a ratio. The sky's ratios are never whole numbers, so a clockmaker looks for
 * a fraction that is close enough and whose parts can be split into tooth counts that can be cut.
 * Achille Brocot, a clockmaker, published the tree search below in 1861 for exactly this.
 */

export interface Fraction {
  n: number;
  d: number;
}

/** One position in the Stern-Brocot tree: the answer lies between lo and hi; mid is the guess. */
export interface BrocotStep {
  lo: Fraction;
  hi: Fraction;
  mid: Fraction;
}

const mediant = (a: Fraction, b: Fraction): Fraction => ({ n: a.n + b.n, d: a.d + b.d });

export function brocotStart(): BrocotStep {
  return { lo: { n: 0, d: 1 }, hi: { n: 1, d: 0 }, mid: { n: 1, d: 1 } };
}

/** Takes one step: 'faster' when the guess is too small, 'slower' when it is too big. */
export function brocotNext(s: BrocotStep, move: 'faster' | 'slower'): BrocotStep {
  const lo = move === 'faster' ? s.mid : s.lo;
  const hi = move === 'slower' ? s.mid : s.hi;
  return { lo, hi, mid: mediant(lo, hi) };
}

/** The step that closes in on `target`, or null when the guess already equals it. */
export function brocotMove(s: BrocotStep, target: number): 'faster' | 'slower' | null {
  const v = s.mid.n / s.mid.d;
  return v === target ? null : v < target ? 'faster' : 'slower';
}

/**
 * Every fraction on the walk to `target` that is closer than all simpler ones, up to a largest
 * part of `max`.
 */
export function bestFractions(target: number, max: number): Fraction[] {
  const out: Fraction[] = [];
  let best = Infinity;
  let s = brocotStart();
  while (Math.max(s.mid.n, s.mid.d) <= max) {
    const err = Math.abs(s.mid.n / s.mid.d - target);
    if (err < best) {
      best = err;
      out.push(s.mid);
    }
    const move = brocotMove(s, target);
    if (!move) break;
    s = brocotNext(s, move);
  }
  return out;
}

/**
 * Cuts a long ladder from `bestFractions` down to about `rungs`, evenly spaced in accuracy from
 * the roughest to the closest. Where several are about as close, it keeps the one whose largest
 * prime is smallest, because that's the easiest to make from wheels.
 */
export function shortlist(ladder: readonly Fraction[], target: number, rungs = 60): Fraction[] {
  const last = ladder.at(-1);
  if (!last || ladder.length <= rungs) return [...ladder];
  const closeness = (f: Fraction): number => -Math.log(Math.abs(f.n / f.d - target) || 1e-16);
  const [low, high] = [closeness(ladder[0]!), closeness(last)];
  const hardest = (f: Fraction): number => Math.max(1, ...primeFactors(f.n), ...primeFactors(f.d));
  const best = new Map<number, { f: Fraction; prime: number }>();
  for (const f of ladder) {
    if (f === last) continue;
    const rung = Math.floor(((closeness(f) - low) / (high - low)) * (rungs - 1));
    const prime = hardest(f);
    if (prime < (best.get(rung)?.prime ?? Infinity)) best.set(rung, { f, prime });
  }
  return [...[...best.values()].map((x) => x.f), last];
}

export function primeFactors(n: number): number[] {
  const out: number[] = [];
  let m = Math.abs(Math.trunc(n));
  for (let p = 2; p * p <= m; p++) {
    while (m % p === 0) {
      out.push(p);
      m /= p;
    }
  }
  if (m > 1) out.push(m);
  return out;
}

/** A chain of meshing pairs: each driver pushes its driven wheel, which shares the next arbor. */
export interface Train {
  drivers: number[];
  driven: number[];
  /** Output turns per input turn, ignoring direction. */
  ratio: number;
  teeth: number;
}

interface Product {
  value: number;
  parts: number[];
  sum: number;
}

/** All products of `k` counts (order ignored), sorted, keeping the fewest teeth for each value. */
function products(counts: readonly number[], k: number): Product[] {
  const found = new Map<number, Product>();
  const walk = (from: number, value: number, parts: number[], sum: number): void => {
    if (parts.length === k) {
      const old = found.get(value);
      if (!old || sum < old.sum) found.set(value, { value, parts: [...parts], sum });
      return;
    }
    for (let i = from; i < counts.length; i++) {
      const c = counts[i]!;
      parts.push(c);
      walk(i, value * c, parts, sum + c);
      parts.pop();
    }
  };
  walk(0, 1, [], 0);
  return [...found.values()].sort((a, b) => a.value - b.value);
}

const toTrain = (num: Product, den: Product): Train => ({
  drivers: num.parts,
  driven: den.parts,
  ratio: num.value / den.value,
  teeth: num.sum + den.sum,
});

/** The closest train to `target` using exactly `pairs` meshing pairs cut from `counts`. */
export function closestTrain(
  target: number,
  counts: readonly number[],
  pairs: number,
): Train | null {
  const list = products(counts, pairs);
  let best: Train | null = null;
  let bestErr = Infinity;
  let j = 0;
  // Both lists run upwards, so as the driven product grows the matching driver product only ever
  // moves forward too.
  for (const den of list) {
    const want = target * den.value;
    while (j < list.length - 1 && list[j]!.value < want) j++;
    for (const num of [list[j - 1], list[j]]) {
      if (!num) continue;
      const err = Math.abs(num.value / den.value - target);
      const teeth = num.sum + den.sum;
      if (err < bestErr || (err === bestErr && best && teeth < best.teeth)) {
        bestErr = err;
        best = toTrain(num, den);
      }
    }
  }
  return best;
}

/** The train with the fewest teeth whose ratio is within `tolerance` of `target`. */
export function thriftiestTrain(
  target: number,
  tolerance: number,
  counts: readonly number[],
  pairs: number,
): Train | null {
  const list = products(counts, pairs);
  let best: Train | null = null;
  let from = 0;
  for (const den of list) {
    // A hair wider than asked, since these round. The check below has the final say.
    const low = (target - tolerance) * den.value * (1 - 1e-12);
    const high = (target + tolerance) * den.value * (1 + 1e-12);
    while (from < list.length && list[from]!.value < low) from++;
    for (let i = from; i < list.length && list[i]!.value <= high; i++) {
      const num = list[i]!;
      if (Math.abs(num.value / den.value - target) > tolerance) continue;
      if (!best || num.sum + den.sum < best.teeth) best = toTrain(num, den);
    }
  }
  return best;
}
