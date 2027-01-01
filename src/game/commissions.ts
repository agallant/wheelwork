/** The campaign: every commission, who wants it, and what counts as a good job. */
import { orbit, PERIOD, type Planet } from '../sky/ephemeris';
import type { Criterion, Goal, Job } from './score';

export type DialFace =
  'plain' | 'hours' | 'seconds' | 'week' | 'moon' | 'tide' | 'year' | 'zodiac' | 'months' | 'saros';

export interface CommissionGoal extends Goal {
  face: DialFace;
}

export interface Commission extends Job {
  id: string;
  chapter: string;
  title: string;
  patron: string;
  /** What the patron writes. */
  letter: string;
  /** What the workshop notebook says about how to go about it. */
  note: string;
  /** What turns the drive arbor. */
  drive: string;
  goals: readonly CommissionGoal[];
  /** Guineas for the first star. Each further star pays half as much again. */
  fee: number;
  /** The dividing plate that all three stars need. */
  plate: 'village' | 'hindley' | 'ramsden';
  /** The hand is fitted with a pin and slot. */
  slot?: boolean;
  /** Finishing this fits the train into the grand orrery. */
  orrery?: Planet | 'moon';
}

export interface Chapter {
  id: string;
  name: string;
  intro: string;
  /** Commissions that must be done before this chapter opens. */
  needs: number;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'village',
    name: 'The village',
    intro: 'A bench, a file and a plate with a few rings of holes. Learn what two wheels do.',
    needs: 0,
  },
  {
    id: 'almanac',
    name: 'The almanac',
    intro: 'The sky doesn’t count in whole numbers. Get close enough that nobody notices.',
    needs: 4,
  },
  {
    id: 'observatory',
    name: 'The observatory',
    intro: 'Each planet you get right is fitted to your own grand orrery.',
    needs: 8,
  },
  {
    id: 'arm',
    name: 'The turning arm',
    intro: 'Mount the whole train on an arm that turns, and a few wheels can do impossible things.',
    needs: 13,
  },
  {
    id: 'uneven',
    name: 'The uneven sky',
    intro: 'Planets hurry when they’re near the Sun. A pin and a slot can hurry with them.',
    needs: 17,
  },
  {
    id: 'wreck',
    name: 'The wreck',
    intro:
      'Divers have brought up a lump of green bronze, two thousand years old, with gears in it.',
    needs: 20,
  },
];

const exact: Criterion = { kind: 'exact' };
const years = (n: number): Criterion => ({ kind: 'years', years: n });
const fit = (n: number): Criterion => ({ kind: 'fit', max: n });
const teeth = (n: number): Criterion => ({ kind: 'teeth', max: n });

const MINUTE = 1 / 1440;
const HOUR = 1 / 24;

/** A dial whose ratio people decided, so it can be exactly right. */
const set = (
  id: string,
  label: string,
  ratio: [number, number],
  direction: Goal['direction'],
  face: DialFace,
): CommissionGoal => ({
  id,
  label,
  period: 1,
  exact: ratio,
  direction,
  tolerance: 1,
  unit: 'parts',
  perTurn: 60,
  face,
});

const ZODIAC = { unit: 'degrees', perTurn: 360, face: 'zodiac' } as const;

const planet = (p: Planet, label: string, tolerance: number): CommissionGoal => ({
  id: p,
  label,
  period: orbit(p).periodDays,
  direction: 'same',
  tolerance,
  ...ZODIAC,
});

const unevenPlanet = (p: Planet, label: string, tolerance: number): CommissionGoal => {
  const { eccentricity, perihelion } = orbit(p);
  return { ...planet(p, label, tolerance), uneven: { eccentricity, perihelion } };
};

const MOON_AGE: CommissionGoal = {
  id: 'moon',
  label: 'Age of the Moon',
  period: PERIOD.synodicMonth,
  direction: 'same',
  tolerance: 1,
  unit: 'days',
  perTurn: PERIOD.synodicMonth,
  face: 'moon',
};

const METON: CommissionGoal = {
  id: 'meton',
  label: 'Month of the 19-year calendar',
  // Five turns of a spiral dial hold the 235 months of the cycle.
  period: (235 * PERIOD.synodicMonth) / 5,
  direction: 'same',
  tolerance: 1,
  unit: 'months',
  perTurn: 47,
  face: 'months',
};

const SAROS: CommissionGoal = {
  id: 'saros',
  label: 'Month of the eclipse cycle',
  period: (223 * PERIOD.synodicMonth) / 4,
  direction: 'same',
  tolerance: 1,
  unit: 'months',
  perTurn: 55.75,
  face: 'saros',
};

const SIDEREAL_MOON: CommissionGoal = {
  id: 'moon',
  label: 'The Moon among the stars',
  period: PERIOD.siderealMonth,
  direction: 'same',
  tolerance: 6,
  ...ZODIAC,
};

export const COMMISSIONS: readonly Commission[] = [
  // ------------------------------------------------------------------------------- The village
  {
    id: 'spit',
    chapter: 'village',
    title: 'The roasting jack',
    patron: 'Marigold Pym, the Three Tuns',
    letter:
      'The falling weight turns my spit once a minute and the goose comes out black on one side and raw on the other. Make it turn once in two minutes. I don’t mind which way round.',
    note: 'A wheel with twice the teeth turns half as fast. Put a wheel on the drive arbor, then mesh a bigger one with it, and fit the hand to that.',
    drive: 'The weight, one turn a minute',
    drivePeriod: MINUTE,
    goals: [set('spit', 'The spit', [1, 2], 'any', 'plain')],
    stars: [exact, teeth(60), teeth(36)],
    fee: 12,
    plate: 'village',
  },
  {
    id: 'sign',
    chapter: 'village',
    title: 'A matter of direction',
    patron: 'Tobias Reed, miller',
    letter:
      'I want a painted sun over the mill door, going round once for every three turns of the shaft. It has to go the same way as the shaft. The last fellow built it backwards and the village still laughs.',
    note: 'Meshing wheels turn opposite ways, so every mesh flips the direction. A wheel in between, called an idler, flips it back. Its size doesn’t change the speed.',
    drive: 'The mill shaft',
    drivePeriod: MINUTE,
    goals: [set('sun', 'The painted sun', [1, 3], 'same', 'plain')],
    stars: [exact, teeth(90), teeth(60)],
    fee: 14,
    plate: 'village',
  },
  {
    id: 'hour',
    chapter: 'village',
    title: 'Hour hand wanted',
    patron: 'The Reverend A. Lisle',
    letter:
      'The church clock has one hand, and it shows the minutes. My parishioners arrive at twenty past something. Could you add a hand for the hours?',
    note: 'Twelve to one is too much for a single pair on this plate. Do it in two stages: fix a small wheel to the same arbor as a big one, and let it drive the next.',
    drive: 'The minute hand, one turn an hour',
    drivePeriod: HOUR,
    goals: [set('hour', 'Hours', [1, 12], 'same', 'hours')],
    stars: [exact, teeth(150), teeth(112)],
    fee: 16,
    plate: 'village',
  },
  {
    id: 'pulse',
    chapter: 'village',
    title: 'The doctor’s watch',
    patron: 'Dr. Ines Okafor',
    letter:
      'I count pulses against my own breathing, which is no way to practise medicine. Give my minute hand a companion that goes round once every minute, in the same direction.',
    note: 'To speed up, let the big wheels drive the small ones. Sixty times is a lot, so share it between two pairs.',
    drive: 'The minute hand, one turn an hour',
    drivePeriod: HOUR,
    goals: [set('second', 'Seconds', [60, 1], 'same', 'seconds')],
    stars: [exact, teeth(240), teeth(214)],
    fee: 18,
    plate: 'village',
  },
  {
    id: 'week',
    chapter: 'village',
    title: 'Is it Tuesday?',
    patron: 'Marigold Pym, the Three Tuns',
    letter:
      'The goose was perfect. Now my regulars can’t agree what day it is. One hand, seven names, once round in a week.',
    note: 'Seven is prime, so some wheel in the train has to have a multiple of seven teeth.',
    drive: 'A day wheel, one turn a day',
    drivePeriod: 1,
    goals: [set('week', 'Day of the week', [1, 7], 'same', 'week')],
    stars: [exact, teeth(108), teeth(88)],
    fee: 18,
    plate: 'village',
  },
  {
    id: 'school',
    chapter: 'village',
    title: 'Two hands from one wheel',
    patron: 'Hester Vane, schoolmistress',
    letter:
      'The children learn twelve hours and the railway runs on twenty-four. I want both hands on one clock, and I can’t pay for two clocks.',
    note: 'One arbor can drive as many wheels as you like. Build the first hand, then branch off somewhere along its train for the second.',
    drive: 'The minute hand, one turn an hour',
    drivePeriod: HOUR,
    goals: [
      set('hour', 'Twelve hours', [1, 12], 'same', 'hours'),
      set('rail', 'Twenty-four hours', [1, 24], 'same', 'hours'),
    ],
    stars: [exact, teeth(260), teeth(170)],
    fee: 24,
    plate: 'village',
  },
  // ------------------------------------------------------------------------------- The almanac
  {
    id: 'moon',
    chapter: 'almanac',
    title: 'A Moon for the long-case clock',
    patron: 'Squire Edmund Hale',
    letter:
      'I ride home from dinner by moonlight, or I ride into a ditch. Put the Moon’s age on my clock. It may be a day out. It may not be two.',
    note: 'From one new Moon to the next is 29.5306 days. No wheels give that exactly. Use the notebook to find a fraction that’s close, then split it into tooth counts.',
    drive: 'A day wheel, one turn a day',
    drivePeriod: 1,
    goals: [MOON_AGE],
    stars: [years(2), years(100), teeth(130)],
    fee: 24,
    plate: 'hindley',
  },
  {
    id: 'tide',
    chapter: 'almanac',
    title: 'High water',
    patron: 'Captain Ruth Calder',
    letter:
      'High water comes about twelve hours and twenty-five minutes after the last one. I need a hand that goes round in exactly that, give or take half an hour, or I’ll be sitting on a sandbank again.',
    note: 'The tide runs on the Moon’s time, so its hand is only a little slower than the hour hand. Ratios close to one need two wheels that are nearly the same size.',
    drive: 'The hour hand, one turn in 12 hours',
    drivePeriod: 0.5,
    goals: [
      {
        id: 'tide',
        label: 'State of the tide',
        period: PERIOD.tide,
        direction: 'same',
        tolerance: 30,
        unit: 'minutes',
        perTurn: PERIOD.tide * 1440,
        face: 'tide',
      },
    ],
    stars: [years(2), years(100), teeth(120)],
    fee: 26,
    plate: 'hindley',
  },
  {
    id: 'sidereal',
    chapter: 'almanac',
    title: 'Star time',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'The stars come back to the same place four minutes early every night. I want a clock that agrees with them and not with the Sun. I point a telescope by it, so four minutes is as wrong as it may ever be.',
    note: 'The stars gain one whole turn on the Sun every year, so a year of 365.2422 days holds 366.2422 star days.',
    drive: 'A day wheel, one turn a day',
    drivePeriod: 1,
    goals: [
      {
        id: 'star',
        label: 'Sidereal time',
        period: PERIOD.siderealDay,
        direction: 'same',
        tolerance: 4,
        unit: 'minutes',
        perTurn: 1440,
        face: 'hours',
      },
    ],
    stars: [years(1), years(50), teeth(120)],
    fee: 28,
    plate: 'ramsden',
  },
  {
    id: 'year',
    chapter: 'almanac',
    title: 'The slowest hand',
    patron: 'The Almanac Office',
    letter:
      'Our readers want a clock that shows the date. One turn of the hand must take one year, leap days and all. Kindly keep it within a day.',
    note: 'A ratio of 365 needs three pairs. Each pair multiplies, so aim for about seven to one from each. Three meshes reverse the hand, so you’ll want an idler.',
    drive: 'A day wheel, one turn a day',
    drivePeriod: 1,
    goals: [
      {
        id: 'year',
        label: 'Day of the year',
        period: PERIOD.tropicalYear,
        direction: 'same',
        tolerance: 1,
        unit: 'days',
        perTurn: PERIOD.tropicalYear,
        face: 'year',
      },
    ],
    stars: [years(3), years(100), teeth(260)],
    fee: 34,
    plate: 'hindley',
  },
  {
    id: 'harbour',
    chapter: 'almanac',
    title: 'The harbour clock',
    patron: 'The Harbour Board',
    letter:
      'Captain Calder showed us the tide hand. The Board would like one on the quay, with the Moon’s age beside it, for the boats that go out at night.',
    note: 'The Moon makes the tides, so the two hands are related: there are 57 tides in one Moon, very nearly. Driving one hand from the other’s train may save a good deal of brass.',
    drive: 'The hour hand, one turn in 12 hours',
    drivePeriod: 0.5,
    goals: [
      {
        id: 'tide',
        label: 'State of the tide',
        period: PERIOD.tide,
        direction: 'same',
        tolerance: 30,
        unit: 'minutes',
        perTurn: PERIOD.tide * 1440,
        face: 'tide',
      },
      MOON_AGE,
    ],
    stars: [years(2), years(20), teeth(290)],
    fee: 40,
    plate: 'hindley',
  },
  // --------------------------------------------------------------------------- The observatory
  {
    id: 'venus',
    chapter: 'observatory',
    title: 'Venus',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'You gave me star time, so now I’m greedy. I want the whole solar system in brass. Start with Venus: once round the Sun in 224.7 days, and never more than two degrees out.',
    note: 'Every planet is driven from the year arbor. Two stages that start and end on the same centre are called a reverted train, and your orrery is built from them.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [planet('venus', 'Venus', 2)],
    stars: [years(50), years(1000), teeth(84)],
    fee: 40,
    plate: 'hindley',
    orrery: 'venus',
  },
  {
    id: 'mars',
    chapter: 'observatory',
    title: 'Mars',
    patron: 'Caroline Ashdown, comet hunter',
    letter: 'Mars next. It takes 687 days, and it has made fools of better astronomers than me.',
    note: 'The fraction you want is a little over a half. Huygens used 84 over 158 in 1682.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [planet('mars', 'Mars', 2)],
    stars: [years(50), years(1000), teeth(92)],
    fee: 40,
    plate: 'hindley',
    orrery: 'mars',
  },
  {
    id: 'jupiter',
    chapter: 'observatory',
    title: 'Jupiter',
    patron: 'Caroline Ashdown, comet hunter',
    letter: 'Jupiter takes nearly twelve years. Patience, and a large wheel.',
    note: 'The period is 11.862 years. Try to find wheels for 83 over 7, which is 11.857.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [planet('jupiter', 'Jupiter', 2)],
    stars: [years(100), years(3000), teeth(100)],
    fee: 44,
    plate: 'hindley',
    orrery: 'jupiter',
  },
  {
    id: 'mercury',
    chapter: 'observatory',
    title: 'Mercury',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'Copernicus is said to have died without ever seeing Mercury. I’d settle for a brass one. It goes round in 88 days.',
    note: 'This time the output is faster than the drive: a little over four turns a year.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [planet('mercury', 'Mercury', 2)],
    stars: [years(25), years(300), teeth(110)],
    fee: 44,
    plate: 'hindley',
    orrery: 'mercury',
  },
  {
    id: 'saturn',
    chapter: 'observatory',
    title: 'Saturn',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'Saturn is the last of the planets the ancients knew, and the slowest at twenty-nine and a half years. I may not live to see it go round twice. Build it so that someone else can.',
    note: 'The period is 29.457 years. With two pairs the best you can do depends on which primes your plate can cut.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [planet('saturn', 'Saturn', 2)],
    stars: [years(200), years(5000), teeth(135)],
    fee: 48,
    plate: 'hindley',
    orrery: 'saturn',
  },
  {
    id: 'lunar',
    chapter: 'observatory',
    title: 'The Moon among the stars',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'And the Earth needs its Moon. Against the stars it comes round in 27.32 days, which is thirteen and a bit turns a year. It moves quickly, so I’ll forgive you six degrees.',
    note: 'The Greeks found that 19 years hold 254 of these months, and 254 is twice 127. That’s a prime your plate may not reach, but it isn’t the only way in.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [SIDEREAL_MOON],
    stars: [years(10), years(1000), teeth(120)],
    fee: 50,
    plate: 'hindley',
    orrery: 'moon',
  },
  // ------------------------------------------------------------------------------ The turning arm
  {
    id: 'paradox',
    chapter: 'arm',
    title: 'Ferguson’s wager',
    patron: 'James Ferguson’s great-grandson',
    letter:
      'My ancestor won a bet with this. An arm goes round and round, and a wheel riding on the end of it never turns at all. It always points the same way. I’ve lost the drawings.',
    note: 'Here the first wheel is bolted to the bench and everything else rides round it on the arm. The hand’s speed is one minus the train’s ratio. For a hand that stands still, the train must be exactly one to one, turning the same way.',
    drive: 'The arm, one turn a minute',
    drivePeriod: MINUTE,
    arm: true,
    goals: [
      {
        id: 'still',
        label: 'The wheel that won’t turn',
        period: 0,
        exact: [0, 1],
        direction: 'any',
        tolerance: 1,
        unit: 'parts',
        perTurn: 60,
        face: 'plain',
      },
    ],
    stars: [exact, teeth(60), teeth(36)],
    fee: 50,
    plate: 'village',
  },
  {
    id: 'nodes',
    chapter: 'arm',
    title: 'The dragon’s head',
    patron: 'The Astronomer at Jaipur',
    letter:
      'Eclipses happen only where the Moon’s path crosses the Sun’s. We call the crossings Rahu and Ketu, the head and tail of a dragon. They creep backwards round the zodiac once in 18.6 years.',
    note: 'Backwards and slow. On an arm you need a train just a little faster than one to one, so that the hand slips behind.',
    drive: 'The arm, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    arm: true,
    goals: [
      {
        id: 'node',
        label: 'The Moon’s node',
        period: PERIOD.lunarNodes,
        direction: 'opposite',
        tolerance: 2,
        ...ZODIAC,
      },
    ],
    stars: [years(50), years(1000), teeth(70)],
    fee: 56,
    plate: 'hindley',
  },
  {
    id: 'apogee',
    chapter: 'arm',
    title: 'Where the Moon looms large',
    patron: 'Captain Ruth Calder',
    letter:
      'The worst tides come when the Moon is at its nearest, and the place where that happens drifts right round the sky in under nine years. I’d like to see the big ones coming.',
    note: 'The drift is forwards, 8.85 years to a turn, so the train must be slightly slower than one to one.',
    drive: 'The arm, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    arm: true,
    goals: [
      {
        id: 'apsis',
        label: 'The Moon’s nearest point',
        period: PERIOD.lunarApsides,
        direction: 'same',
        tolerance: 2,
        ...ZODIAC,
      },
    ],
    stars: [years(50), years(1000), teeth(66)],
    fee: 56,
    plate: 'hindley',
  },
  {
    id: 'tenthousand',
    chapter: 'arm',
    title: 'Ten thousand to one',
    patron: 'Ada Brunt, engineer',
    letter:
      'I have a flywheel that turns ten thousand times while a valve must turn once, and I have room for four wheels. Everyone tells me it can’t be done with four wheels.',
    note: 'One minus a ratio can be very small when the ratio is very nearly one. Think of 99 times 101, and 100 times 100.',
    drive: 'The arm, one turn a second',
    drivePeriod: MINUTE / 60,
    arm: true,
    goals: [set('valve', 'The valve', [1, 10000], 'any', 'plain')],
    stars: [exact, teeth(410), teeth(400)],
    fee: 64,
    plate: 'ramsden',
  },
  {
    id: 'greatyear',
    chapter: 'arm',
    title: 'The Great Year',
    patron: 'An unsigned letter, postmarked Alexandria',
    letter:
      'The pole of the heavens wanders in a circle, and the equinoxes with it, backwards, once in about 25,772 years. Hipparchus noticed. Make a hand that shows it. You will not see it move.',
    note: 'The ratio has to miss one by about one part in 25,772. Look for two products that differ by only one or two.',
    drive: 'The arm, one turn a year',
    drivePeriod: 365.25,
    arm: true,
    goals: [
      {
        id: 'equinox',
        label: 'The spring equinox',
        period: PERIOD.precession,
        direction: 'opposite',
        tolerance: 2,
        ...ZODIAC,
      },
    ],
    stars: [years(1000), years(25772), teeth(610)],
    fee: 80,
    plate: 'ramsden',
  },
  // ----------------------------------------------------------------------------- The uneven sky
  {
    id: 'sun',
    chapter: 'uneven',
    title: 'The long summer',
    patron: 'The Almanac Office',
    letter:
      'A reader points out that the northern summer is four and a half days longer than the winter, and that our clock says otherwise. The reader is correct. Please fix the Sun. Half a degree, no worse.',
    note: 'The Earth runs fastest in January, at 103° on the zodiac. Let a pin on one wheel push a slot in another whose centre is a little to one side. The offset should be about twice the orbit’s eccentricity, which is 0.0167.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [{ ...unevenPlanet('earth', 'The Earth', 0.5) }],
    stars: [years(100), fit(0.05), teeth(36)],
    fee: 60,
    plate: 'village',
    slot: true,
    orrery: 'earth',
  },
  {
    id: 'jupiter2',
    chapter: 'uneven',
    title: 'Jupiter, properly',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'Your Jupiter keeps good time and is still five degrees from the real one, half the time. It isn’t your fault. The orbit isn’t a circle. Can you get it within one degree?',
    note: 'The eccentricity is 0.0485 and the planet is fastest at 14°. Set the slot first and watch the error curve flatten, then see how long your old train lasts.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [unevenPlanet('jupiter', 'Jupiter', 1)],
    stars: [years(100), fit(0.17), teeth(100)],
    fee: 64,
    plate: 'hindley',
    slot: true,
    orrery: 'jupiter',
  },
  {
    id: 'mars2',
    chapter: 'uneven',
    title: 'The war with Mars',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'Kepler fought Mars for years and called it a war. He won by giving up on circles. We have only circles, and a pin, and a slot. One and a half degrees would satisfy me.',
    note: 'The eccentricity is 0.0934, and Mars is fastest at 336°.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [unevenPlanet('mars', 'Mars', 1.5)],
    stars: [years(50), fit(0.45), teeth(92)],
    fee: 70,
    plate: 'hindley',
    slot: true,
    orrery: 'mars',
  },
  {
    id: 'mercury2',
    chapter: 'uneven',
    title: 'Quicksilver',
    patron: 'Caroline Ashdown, comet hunter',
    letter:
      'Last and worst. Mercury’s orbit is so lopsided that a plain hand is wrong by more than twenty degrees. Get it to three, and I’ll tell everyone who built it.',
    note: 'The eccentricity is 0.2056, fastest at 77°. Twice the eccentricity is only a first guess for an orbit this lopsided, so nudge the offset and watch the curve.',
    drive: 'The year arbor, one turn a year',
    drivePeriod: PERIOD.siderealYear,
    goals: [unevenPlanet('mercury', 'Mercury', 3)],
    stars: [years(25), fit(2.05), teeth(130)],
    fee: 80,
    plate: 'hindley',
    slot: true,
    orrery: 'mercury',
  },
  // ---------------------------------------------------------------------------------- The wreck
  {
    id: 'meton',
    chapter: 'wreck',
    title: 'The spiral calendar',
    patron: 'Dr. Eleni Stathatos, the museum at Athens',
    letter:
      'The largest dial on the back is a spiral of five turns, divided into 235 months. Somebody in the second century BC wanted to know exactly when to hold the games. Rebuild its train.',
    note: 'Nineteen years hold 235 months, so this hand turns five times in 19 years. The makers used 53-tooth wheels twice, where they cancel out.',
    drive: 'The Sun wheel, one turn a year',
    drivePeriod: PERIOD.tropicalYear,
    goals: [METON],
    stars: [years(100), years(5000), teeth(60)],
    fee: 70,
    plate: 'hindley',
  },
  {
    id: 'saros',
    chapter: 'wreck',
    title: 'The eclipse dial',
    patron: 'Dr. Eleni Stathatos, the museum at Athens',
    letter:
      'The lower spiral has four turns and 223 months, with small glyphs for eclipses of the Sun and the Moon. We counted the teeth on the big wheel with X-rays. There are 223.',
    note: 'After 223 months the Sun, Moon and node line up again and eclipses repeat. The prime 223 needs a very fine plate, but the notebook may know a cheaper way to get close.',
    drive: 'The Sun wheel, one turn a year',
    drivePeriod: PERIOD.tropicalYear,
    goals: [SAROS],
    stars: [years(100), years(1000), teeth(70)],
    fee: 76,
    plate: 'hindley',
  },
  {
    id: 'callippic',
    chapter: 'wreck',
    title: 'Callippus’s correction',
    patron: 'Dr. Eleni Stathatos, the museum at Athens',
    letter:
      'There is a tiny dial inside the spiral, with four divisions. We think it counts the 76-year cycle of Callippus, who found that Meton’s calendar was a quarter of a day too long.',
    note: 'Seventy-six to one. It’s four times nineteen, which means a nineteen has to get in somewhere.',
    drive: 'The Sun wheel, one turn a year',
    drivePeriod: PERIOD.tropicalYear,
    goals: [set('callippus', 'The 76-year cycle', [1, 76], 'same', 'plain')],
    stars: [exact, teeth(220), teeth(196)],
    fee: 76,
    plate: 'hindley',
  },
  {
    id: 'antikythera',
    chapter: 'wreck',
    title: 'The mechanism',
    patron: 'Dr. Eleni Stathatos, the museum at Athens',
    letter:
      'We’re opening the gallery in spring and I want it to move. The Moon, the calendar and the eclipse dial, all from one wheel turned by hand, as it was made. It’s the oldest computer in the world. Please be careful with it.',
    note: 'The makers fixed a 38 and a 53 to one arbor, drove the 38 from a 64, and everything on the back of the machine branches off from there.',
    drive: 'The Sun wheel, one turn a year',
    drivePeriod: PERIOD.tropicalYear,
    goals: [
      { ...SIDEREAL_MOON, period: 1 / (1 / PERIOD.synodicMonth + 1 / PERIOD.tropicalYear) },
      METON,
      SAROS,
    ],
    stars: [years(20), years(1000), teeth(300)],
    fee: 150,
    plate: 'hindley',
  },
];

export const commissionById = (id: string): Commission | undefined =>
  COMMISSIONS.find((c) => c.id === id);
