/**
 * The daily commission. Everyone gets the same one on the same date, worked out on the device:
 * a real body to follow, and a rack holding only a few wheels.
 */
import { closestTrain, thriftiestTrain } from '../core/approx';
import { hashText, mulberry32 } from '../core/random';
import { PERIOD } from '../sky/ephemeris';
import type { Commission } from './commissions';

interface Body {
  name: string;
  /** Days for one turn. */
  period: number;
  fact: string;
}

const Y = 365.25;

export const BODIES: readonly Body[] = [
  {
    name: 'Io',
    period: 1.769138,
    fact: 'Its volcanoes are powered by being squeezed once every orbit.',
  },
  {
    name: 'Europa',
    period: 3.551181,
    fact: 'It goes round Jupiter once for every two turns of Io, almost exactly.',
  },
  {
    name: 'Ganymede',
    period: 7.154553,
    fact: 'It is the largest moon there is, bigger than the planet Mercury.',
  },
  {
    name: 'Callisto',
    period: 16.689017,
    fact: 'Galileo saw it in January 1610 and took it for a star.',
  },
  {
    name: 'Titan',
    period: 15.945421,
    fact: 'Christiaan Huygens found it in 1655. He also built clocks.',
  },
  {
    name: 'Rhea',
    period: 4.518212,
    fact: 'Cassini found it in 1672 from the new observatory in Paris.',
  },
  {
    name: 'Iapetus',
    period: 79.3215,
    fact: 'One side is bright as snow and the other is as dark as coal.',
  },
  {
    name: 'Phobos',
    period: 0.31891,
    fact: 'It rises in the west, because it laps Mars three times a day.',
  },
  {
    name: 'Deimos',
    period: 1.262441,
    fact: 'From Mars it hangs in the sky for more than two days at a time.',
  },
  {
    name: 'Titania',
    period: 8.705867,
    fact: 'William Herschel named no moons. His son chose Shakespeare.',
  },
  {
    name: 'Oberon',
    period: 13.463234,
    fact: 'It was found in 1787, six years after Uranus itself.',
  },
  {
    name: 'Charon',
    period: 6.38723,
    fact: 'It and Pluto keep the same faces turned to each other for ever.',
  },
  {
    name: 'Triton',
    period: 5.876854,
    fact: 'It orbits Neptune backwards, so it was probably captured.',
  },
  {
    name: 'a day on Mars',
    period: 1.02749125,
    fact: 'Rover crews live by it, and come to work forty minutes later every day.',
  },
  { name: 'a day on Jupiter', period: 0.41354, fact: 'The largest planet has the shortest day.' },
  {
    name: 'Algol, the Demon Star',
    period: 2.867328,
    fact: 'It dims to a third of its light every time its dark partner passes in front.',
  },
  {
    name: 'the Sun’s own rotation',
    period: 25.38,
    fact: 'Richard Carrington timed it by following sunspots.',
  },
  {
    name: 'the draconic month',
    period: PERIOD.draconicMonth,
    fact: 'The time from one crossing of the Sun’s path to the next.',
  },
  {
    name: 'the anomalistic month',
    period: PERIOD.anomalisticMonth,
    fact: 'The time from one close approach of the Moon to the next.',
  },
  {
    name: 'the return of Mercury',
    period: 115.8775,
    fact: 'The time from one evening appearance to the next.',
  },
  {
    name: 'the return of Venus',
    period: 583.9214,
    fact: 'Five of these fit eight years almost exactly, which the Maya knew.',
  },
  {
    name: 'the return of Mars',
    period: 779.9361,
    fact: 'Every second year or so, Mars comes close and blazes.',
  },
  {
    name: 'the return of Jupiter',
    period: 398.884,
    fact: 'Jupiter is back at its brightest about a month later each year.',
  },
  {
    name: 'the return of Saturn',
    period: 378.0919,
    fact: 'Saturn moves so little that it’s back only two weeks later each year.',
  },
  { name: 'Encke’s Comet', period: 3.3 * Y, fact: 'It has the shortest year of any bright comet.' },
  {
    name: 'Halley’s Comet',
    period: 75.32 * Y,
    fact: 'Halley predicted its return and didn’t live to see it.',
  },
  {
    name: 'Ceres',
    period: 1681.63,
    fact: 'It was found on the first night of the nineteenth century.',
  },
  {
    name: 'Vesta',
    period: 1325.75,
    fact: 'It’s the only asteroid you can see without a telescope.',
  },
  {
    name: 'Eros',
    period: 643.03,
    fact: 'A spacecraft landed on it in 2001, though it wasn’t built to land.',
  },
  { name: 'Uranus', period: 84.02 * Y, fact: 'It rolls round the Sun on its side.' },
  {
    name: 'Neptune',
    period: 164.77 * Y,
    fact: 'It was found with a pencil, from the way Uranus wandered.',
  },
  {
    name: 'Chiron',
    period: 50.71 * Y,
    fact: 'It wanders between Saturn and Uranus, half asteroid and half comet.',
  },
];

const PATRONS = [
  'The Royal Society',
  'A planetarium in Ulm',
  'The Bureau des Longitudes',
  'A retired lighthouse keeper',
  'The Mayor of Prague',
  'A very determined schoolgirl',
  'The Observatory at Ujjain',
  'A ship’s chronometer maker',
  'An anonymous duchess',
  'The Society of Amateur Astronomers',
];

/** The date as the player's own calendar shows it: "2027-01-01". */
export function dateKey(d: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Days from one date key to another, ignoring clock changes. */
export const daysBetween = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export interface DailyCommission extends Commission {
  date: string;
  /** The only tooth counts on today's rack. */
  rack: number[];
  /** Years the best machine with two pairs from this rack would last. Longer trains can beat it. */
  bestYears: number;
}

const ROUND = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
/** Rounds down to a friendly number with one or two figures. */
function friendly(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  return p * (ROUND.filter((r) => r * p <= x * (1 + 1e-9)).at(-1) ?? 1);
}

const EPOCH = '2027-01-01';

export function dailyCommission(date: string): DailyCommission {
  const random = mulberry32(hashText(`wheelwork ${date}`));
  // Walk the list in a shuffled order that changes every lap, so nothing repeats within a lap.
  const day = daysBetween(EPOCH, date);
  const lap = Math.floor(day / BODIES.length);
  const order = BODIES.map((_, i) => i);
  const shuffle = mulberry32(hashText(`lap ${lap}`));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const body = BODIES[order[day - lap * BODIES.length]!]!;

  // Drive slow things from a year arbor and quick things from a day wheel.
  const yearly = body.period > 60;
  const slow = body.period > 40 * Y;
  const drivePeriod = slow ? 10 * Y : yearly ? Y : 1;
  const target = drivePeriod / body.period;
  const tolerance = 6;

  for (let draw = 0; ; draw++) {
    const rack = new Set<number>();
    while (rack.size < 4) rack.add(10 + Math.floor(random() * 12));
    while (rack.size < 14) rack.add(22 + Math.floor(random() * 79));
    const counts = [...rack].sort((a, b) => a - b);
    const yearsFor = (ratio: number): number =>
      tolerance / 360 / (Math.abs(ratio - target) * (Y / drivePeriod));
    const best = closestTrain(target, counts, 2)!;
    const bestYears = yearsFor(best.ratio);
    // Redraw a rack that has nothing close, unless luck has been bad for a while.
    const miss = Math.abs(best.ratio / target - 1);
    if (miss === 0 || (miss > 3e-4 && draw < 40)) continue;
    const first = friendly(bestYears / 12);
    const second = friendly(bestYears / 1.5);
    const gap = tolerance / 360 / (first * (Y / drivePeriod));
    const light = thriftiestTrain(target, gap, counts, 2)!;
    // The thrift star has to be a different machine from the accurate one.
    if (light.teeth >= best.teeth && draw < 80) continue;
    return {
      date,
      rack: counts,
      bestYears,
      id: `daily-${date}`,
      chapter: 'daily',
      title: body.name.charAt(0).toUpperCase() + body.name.slice(1),
      patron: PATRONS[Math.floor(random() * PATRONS.length)]!,
      letter: `Make us a hand that follows ${body.name}. ${body.fact} We’ve sent a rack of wheels. It’s all we have, so please use nothing else.`,
      note: `One turn takes ${body.period > 2 * Y ? `${(body.period / Y).toFixed(2)} years` : `${body.period.toFixed(4)} days`}. You may use as many of each wheel as you like, but only the sizes on the rack.`,
      drive: slow
        ? 'The decade wheel, one turn in ten years'
        : yearly
          ? 'The year arbor, one turn a year'
          : 'A day wheel, one turn a day',
      drivePeriod,
      goals: [
        {
          id: 'daily',
          label: body.name.charAt(0).toUpperCase() + body.name.slice(1),
          period: body.period,
          direction: 'same',
          tolerance,
          unit: 'degrees',
          perTurn: 360,
          face: 'zodiac',
        },
      ],
      stars: [
        { kind: 'years', years: first },
        { kind: 'years', years: second },
        { kind: 'teeth', max: light.teeth },
      ],
      fee: 30,
      plate: 'village',
    };
  }
}
