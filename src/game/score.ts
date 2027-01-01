/** Judging a finished machine: which way each hand turns, and how long until it's wrong. */
import { eq, rat, toNumber, type Rational } from '../core/rational';
import { slotLead } from '../core/mechanism';
import { trueAnomaly } from '../sky/ephemeris';
import {
  arborOf,
  collisions,
  rateOf,
  ROOT,
  totalTeeth,
  type Bench,
  type SlotSetting,
} from './bench';

export interface Goal {
  id: string;
  /** What the hand shows, such as "Age of the Moon". */
  label: string;
  /** Days for one turn of the hand. Zero means the hand must stand still. */
  period: number;
  /** An exact target in turns per turn of the drive, for ratios that people rather than the sky decided. */
  exact?: [number, number];
  /** Relative to the drive. */
  direction: 'same' | 'opposite' | 'any';
  /** How wrong the hand may get, in `unit`, before someone complains. */
  tolerance: number;
  unit: string;
  /** How many of `unit` make one turn of the dial. */
  perTurn: number;
  /** An orbit that isn't a circle, so the hand has to speed up and slow down. */
  uneven?: { eccentricity: number; perihelion: number };
}

export type Criterion =
  | { kind: 'exact' }
  | { kind: 'years'; years: number }
  /** The hand never strays further than this from an uneven orbit, in the goal's unit. */
  | { kind: 'fit'; max: number }
  | { kind: 'teeth'; max: number };

export interface Job {
  /** Days for one turn of the drive. */
  drivePeriod: number;
  /** The train rides on the turning arm and its first wheel is bolted down. */
  arm?: boolean;
  goals: readonly Goal[];
  /** The first one is what it takes to be paid. Each is worth a star. */
  stars: readonly [Criterion, Criterion, Criterion];
}

export interface GoalResult {
  goal: Goal;
  status: 'no-hand' | 'wrong-way' | 'turning';
  rate: Rational | null;
  /** Years until the hand is out by more than the tolerance. Infinity when it never will be. */
  years: number;
  /** Error gained per year, in the goal's unit. Positive runs fast. */
  drift: number;
  /** The most the hand strays within one revolution, in the goal's unit, drift aside. */
  stray: number;
}

export interface Result {
  goals: GoalResult[];
  years: number;
  teeth: number;
  clash: boolean;
  /** One per star, in the job's order. */
  stars: [boolean, boolean, boolean];
  /** The first star is earned, so the patron pays. */
  accepted: boolean;
}

const YEAR = 365.25;

/** The target speed in turns per turn of the drive, always positive. */
export function targetRate(job: Job, goal: Goal): number {
  if (goal.exact) return goal.exact[0] / goal.exact[1];
  return goal.period ? job.drivePeriod / goal.period : 0;
}

/**
 * How far a slotted hand strays from the true orbit over one revolution, in turns, at each of
 * `samples` mean positions. Even with a perfect period, this much is always there.
 */
export function unevenError(goal: Goal, slot: SlotSetting | undefined, samples = 180): number[] {
  const { eccentricity, perihelion } = goal.uneven!;
  const peri = (perihelion * Math.PI) / 180;
  const offset = slot?.offset ?? 0;
  const direction = ((slot?.direction ?? 0) * Math.PI) / 180;
  return Array.from({ length: samples }, (_, i) => {
    const mean = (i / samples) * 2 * Math.PI;
    const M = mean - peri;
    const truth = Math.atan2(
      Math.sin(trueAnomaly(M, eccentricity) - M),
      Math.cos(trueAnomaly(M, eccentricity) - M),
    );
    return (slotLead(mean, offset, direction) - truth) / (2 * Math.PI);
  });
}

function judgeGoal(job: Job, goal: Goal, bench: Bench): GoalResult {
  const hand = bench.hands[goal.id];
  const none: GoalResult = { goal, status: 'no-hand', rate: null, years: 0, drift: 0, stray: 0 };
  // The drive arbor is no place for a hand: nothing has been built to turn it.
  if (!hand || hand.arbor === ROOT || !arborOf(bench, hand.arbor)) return none;
  const rate = rateOf(bench, hand.arbor, job.arm);
  const speed = toNumber(rate);
  const target = targetRate(job, goal);
  const drivesPerYear = YEAR / job.drivePeriod;
  const allowed = goal.tolerance / goal.perTurn;

  const wrongWay =
    target !== 0 &&
    ((goal.direction === 'same' && speed < 0) || (goal.direction === 'opposite' && speed > 0));
  if (wrongWay) return { goal, status: 'wrong-way', rate, years: 0, drift: 0, stray: 0 };

  const size = target === 0 ? speed : Math.abs(speed);
  const isExact = goal.exact
    ? eq(speed < 0 ? rat(-rate.n, rate.d) : rate, rat(goal.exact[0], goal.exact[1]))
    : size === target;
  // Turns gained per year against the real thing.
  const gain = isExact ? 0 : (size - target) * drivesPerYear;

  let [high, low] = [0, 0];
  if (goal.uneven) {
    const wobble = unevenError(goal, hand.slot);
    high = Math.max(...wobble);
    low = Math.min(...wobble);
  }
  const room = gain >= 0 ? allowed - high : allowed + low;
  const inside = high <= allowed && low >= -allowed;
  const years = !inside ? 0 : gain === 0 ? Infinity : room / Math.abs(gain);
  return {
    goal,
    status: 'turning',
    rate,
    years,
    drift: gain * goal.perTurn,
    stray: Math.max(high, -low) * goal.perTurn,
  };
}

export function meets(
  c: Criterion,
  { years, teeth, goals }: Pick<Result, 'years' | 'teeth' | 'goals'>,
): boolean {
  if (c.kind === 'exact') return years === Infinity;
  if (c.kind === 'fit') return goals.every((g) => g.status === 'turning' && g.stray <= c.max);
  return c.kind === 'years' ? years >= c.years : teeth <= c.max;
}

export function judge(job: Job, bench: Bench): Result {
  const goals = job.goals.map((g) => judgeGoal(job, g, bench));
  const clash = collisions(bench).length > 0;
  const years = clash ? 0 : Math.min(...goals.map((g) => g.years));
  const teeth = totalTeeth(bench);
  const scored = { years, teeth, goals };
  const accepted = !clash && meets(job.stars[0], scored);
  // A thrifty machine that doesn't work earns nothing.
  const [, b, c] = job.stars;
  const stars: Result['stars'] = [
    accepted,
    accepted && meets(b, scored),
    accepted && meets(c, scored),
  ];
  return { goals, years, teeth, clash, stars, accepted };
}
