/**
 * Dividing plates. To cut a wheel you need a plate drilled with the right ring of holes, so for
 * most of history the plate in your workshop decided which tooth counts you could make.
 */
export interface Plate {
  id: string;
  name: string;
  /** Price in guineas. */
  price: number;
  blurb: string;
  counts: readonly number[];
}

const range = (from: number, to: number, step = 1): number[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const sorted = (xs: number[]): number[] => [...new Set(xs)].sort((a, b) => a - b);

export const PLATES: readonly Plate[] = [
  {
    id: 'village',
    name: 'Village plate',
    price: 0,
    blurb: 'Hand-drilled. Round numbers and sevens, 12 to 96 teeth.',
    counts: [
      12, 14, 15, 16, 18, 20, 21, 24, 27, 28, 30, 32, 35, 36, 40, 42, 45, 48, 50, 54, 56, 60, 63,
      64, 70, 72, 75, 80, 84, 90, 96,
    ],
  },
  {
    id: 'hindley',
    name: 'Hindley’s plate',
    price: 60,
    blurb:
      'After Henry Hindley of York. Every count from 10 to 72, primes included, and the even ones to 144.',
    counts: sorted([...range(10, 72), ...range(74, 144, 2)]),
  },
  {
    id: 'ramsden',
    name: 'Ramsden’s engine',
    price: 320,
    blurb: 'After Jesse Ramsden’s dividing engine of 1775. Any count you like, from 10 to 240.',
    counts: range(10, 240),
  },
];

export const plateById = (id: string): Plate => PLATES.find((p) => p.id === id) ?? PLATES[0]!;
