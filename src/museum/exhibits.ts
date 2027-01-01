/** The museum's machines. Each arrives with one wheel lost, and a clue to how many teeth it had. */
import { averageRates, type Machine } from '../core/mechanism';
import { toNumber, type Rational } from '../core/rational';
import type { FittedTrain, OrreryBody } from '../game/progress';
import { antikythera, arborIndex } from './antikythera';

export interface Readout {
  label: string;
  /** What this machine does, as a sentence fragment. */
  value: string;
}

export interface Exhibit {
  id: string;
  name: string;
  when: string;
  price: number;
  story: readonly string[];
  /** What's known about the lost wheel. */
  clue: string;
  answer: number;
  /** The blank the workshop puts in its place to begin with. */
  blank: number;
  /** Range of counts to choose from. */
  from: number;
  to: number;
  /** Said when the right wheel goes in. */
  found: string;
  /** Turns of the input each second. */
  speed: number;
  readouts(teeth: number): Readout[];
  /** What's wrong with a machine that has the wrong wheel. */
  wrong(teeth: number): string;
}

const rate = (m: Machine, arbor: number): number => {
  const all: Rational[] | null = averageRates(m);
  return all ? toNumber(all[arbor]!) : NaN;
};
const figures = (x: number, n = 3): string => String(Number(x.toFixed(n)));

/** Arbors: the crank's arm, the wheel bolted to the rod, and the flywheel's own wheel. */
export function watt(planet: number): Machine {
  return {
    arbors: [
      { name: 'arm', x: 0, y: 0 },
      { name: 'rod', x: 40, y: 0, carrier: 0, fixed: true },
      { name: 'flywheel', x: 0, y: 0 },
    ],
    wheels: [
      { arbor: 2, teeth: 40, layer: 1 },
      { arbor: 1, teeth: planet, layer: 1, module: 40 / planet },
    ],
    meshes: [[0, 1]],
    input: 0,
  };
}

/** Arbors: the arm, the fixed wheel, the thick wheel, then the three thin ones. */
export function ferguson(lost: number): Machine {
  const thin = [lost, 20, 21];
  return {
    arbors: [
      { name: 'arm', x: 0, y: 0 },
      { name: 'fixed', x: 0, y: 0, fixed: true },
      { name: 'thick', x: 20, y: 0, carrier: 0 },
      ...thin.map((n) => ({ name: `thin ${n}`, x: 40, y: 0, carrier: 0 })),
    ],
    wheels: [
      { arbor: 1, teeth: 20, layer: 1 },
      ...[1, 2, 3].map((layer) => ({ arbor: 2, teeth: 20, layer })),
      // A tooth more or less on a wheel of the same size. The paradox depends on it.
      ...thin.map((teeth, i) => ({ arbor: 3 + i, teeth, layer: 1 + i, module: 20 / teeth })),
    ],
    meshes: [
      [0, 1],
      [1, 4],
      [2, 5],
      [3, 6],
    ],
    input: 0,
  };
}

const plain = (...pairs: [number, number][]): FittedTrain => ({ pairs, years: 0 });

/** Huygens' trains. The 20 is an idler, which changes Mercury's direction and not its speed. */
export const huygens = (saturn: number): Partial<Record<OrreryBody, FittedTrain>> => ({
  mercury: plain([121, 12], [7, 20], [20, 17]),
  venus: plain([52, 32]),
  earth: plain([60, 60]),
  mars: plain([84, 158]),
  jupiter: plain([14, 166]),
  saturn: plain([7, saturn]),
});
const lap = (t: FittedTrain): number => t.pairs.reduce((p, [a, b]) => (p * b) / a, 1);

export const EXHIBITS: readonly Exhibit[] = [
  {
    id: 'watt',
    name: 'Sun and planet gear',
    when: 'Birmingham, 1781',
    price: 40,
    story: [
      'Someone else held the patent on the crank, so James Watt’s engines needed another way to turn a wheel. This is the one he patented. His employee William Murdoch is usually given the credit for it.',
      'The outer wheel is bolted to the engine’s connecting rod. It’s carried round the inner wheel but never spins, and that drags the flywheel round faster than any crank could.',
    ],
    clue: 'The wheel on the connecting rod is lost. The flywheel’s own wheel has 40 teeth, and the engine’s owner swore that the flywheel went round exactly twice for each stroke of the engine.',
    answer: 40,
    blank: 26,
    from: 16,
    to: 64,
    found:
      'Two equal wheels, and the flywheel turns twice. One turn comes from being carried round and one from the teeth.',
    speed: 0.16,
    readouts: (n) => [{ label: 'Flywheel', value: `${figures(rate(watt(n), 2))} turns a stroke` }],
    wrong: (n) => `The flywheel turns ${figures(rate(watt(n), 2))} times a stroke. It should be 2.`,
  },
  {
    id: 'ferguson',
    name: 'The mechanical paradox',
    when: 'London, 1750s',
    price: 90,
    story: [
      'James Ferguson, astronomer and showman, built this to win an argument. One thick wheel drives three thin ones, all the same size and all on the same centre. Turn the arm, and one goes forwards, one goes backwards, and one doesn’t turn at all.',
      'The secret is a single tooth. The fixed wheel in the middle and the thick wheel have 20 teeth each.',
    ],
    clue: 'The lowest of the thin wheels is lost. It was the one that crept backwards, and it took 19 turns of the arm to go round once.',
    answer: 19,
    blank: 24,
    from: 12,
    to: 30,
    found:
      '19, 20 and 21 teeth. One tooth fewer loses a little on every turn, one tooth more gains a little, and the one that matches stands still.',
    speed: 0.1,
    readouts: (n) =>
      [3, 4, 5].map((i) => {
        const r = rate(ferguson(n), i);
        const name = ['Lowest wheel', 'Middle wheel', 'Top wheel'][i - 3]!;
        const value = r
          ? `${r > 0 ? 'forwards' : 'backwards'} once in ${figures(Math.abs(1 / r), 1)}`
          : 'never turns';
        return { label: name, value };
      }),
    wrong: (n) => {
      const r = rate(ferguson(n), 3);
      if (!r) return 'That one never turns at all, just like the middle wheel.';
      return r > 0
        ? 'That one creeps forwards. It should go backwards.'
        : `Backwards, but once in ${figures(Math.abs(1 / r), 1)} turns of the arm. It should take 19.`;
    },
  },
  {
    id: 'huygens',
    name: 'Huygens’ planetarium',
    when: 'The Hague, 1682',
    price: 180,
    story: [
      'Christiaan Huygens wanted every planet to keep its true pace, with wheels a clockmaker could really cut. The astronomers’ figure for Saturn was 77,708,431 to 2,640,858.',
      'So he used continued fractions, which find the best small fraction for any ratio. It’s the same trick as your notebook’s, and his planetarium is the reason it’s there.',
    ],
    clue: 'Saturn’s great wheel is lost. It was driven by a pinion of only 7 teeth, turning once a year. By the tables Huygens used, Saturn goes round in 29.43 years.',
    answer: 206,
    blank: 190,
    from: 180,
    to: 230,
    found:
      '206 teeth, driven by 7. The wheel really is that big. In a hundred years it strays from his tables by about an eighth of a degree.',
    speed: 0.35,
    readouts: (n) => {
      const t = huygens(n);
      const names = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn'];
      return (['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn'] as const).map((b, i) => ({
        label: names[i]!,
        value: `${figures(lap(t[b]!))} ${b === 'earth' ? 'year' : 'years'}`,
      }));
    },
    wrong: (n) =>
      `Saturn takes ${figures(n / 7, 2)} years. It should take 29.43, so it’s ${n < 206 ? 'too quick' : 'too slow'}.`,
  },
  {
    id: 'antikythera',
    name: 'The Antikythera mechanism',
    when: 'Greece, about 100 BC',
    price: 350,
    story: [
      'Sponge divers found it in a Roman wreck in 1901: a lump of green bronze with teeth in it. X-rays showed a computer for the sky. Nothing as complicated is known for the next thousand years.',
      'The great wheel turns once a year. The long hand is the Sun and the shorter one the Moon, and the Moon’s hand speeds up and slows down as the real Moon does, because of a pin in a slot that rides on a turntable. The other hands keep the calendar, the eclipses and the games.',
    ],
    clue: 'The Moon’s train goes 64 to 38, then 48 to 24, and then from the lost wheel to one of 32. The Babylonians knew that the Moon laps the stars 254 times in 19 years.',
    answer: 127,
    blank: 112,
    from: 100,
    to: 150,
    found:
      '127 is half of 254, and a prime number. Nobody would cut a wheel of 127 teeth by accident. It’s how scholars knew that the machine was about the Moon.',
    speed: 0.022,
    readouts: (n) => {
      const { machine } = antikythera(n);
      const turns = (arbor: string): number => Math.abs(rate(machine, arborIndex(arbor)));
      return [
        { label: 'Sun', value: 'once a year' },
        { label: 'Moon', value: `${figures(turns('moon') * 19, 1)} times in 19 years` },
        { label: 'Calendar', value: `${figures(turns('n') * 19, 1)} times in 19 years` },
        { label: 'Eclipses', value: `once in ${figures(1 / turns('g'), 2)} years` },
        { label: 'Games', value: `once in ${figures(1 / turns('o'), 2)} years` },
      ];
    },
    wrong: (n) => `The Moon goes round ${figures(2 * n, 0)} times in 19 years. It should be 254.`,
  },
];
