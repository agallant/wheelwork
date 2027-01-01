/**
 * Finds trains for a single dial, the way a very patient clockmaker would. The campaign's star
 * thresholds come from here, and the tests use it to prove that every star can be earned.
 */
import { closestTrain, thriftiestTrain, type Train } from '../core/approx';
import {
  addMesh,
  addWheel,
  emptyBench,
  ROOT,
  setHand,
  type Bench,
  type SlotSetting,
} from './bench';
import { targetRate, unevenError, type Goal, type Job } from './score';

export interface Found {
  train: Train;
  /** An extra wheel that only reverses the direction. */
  idler: boolean;
  teeth: number;
}

/** The train ratio that gives the right hand speed: on an arm, the two differ by the arm's turn. */
function ratioFor(job: Job, goal: Goal): number {
  const target = targetRate(job, goal) * (goal.direction === 'opposite' ? -1 : 1);
  return job.arm ? 1 - target : Math.abs(target);
}

/** Each way of arranging up to `maxPairs` pairs that leaves the hand turning the right way. */
function shapes(job: Job, goal: Goal, maxPairs: number): { pairs: number; idler: boolean }[] {
  const out: { pairs: number; idler: boolean }[] = [];
  // On an arm the train itself must run an even number of meshes, whichever way the hand goes.
  const parity = job.arm || goal.direction === 'same' ? 0 : goal.direction === 'any' ? null : 1;
  for (let pairs = 1; pairs <= maxPairs; pairs++) {
    for (const idler of [false, true]) {
      if (parity === null ? !idler : (pairs + (idler ? 1 : 0)) % 2 === parity) {
        out.push({ pairs, idler });
      }
    }
  }
  return out;
}

const withIdler = (train: Train, idler: boolean, counts: readonly number[]): Found => ({
  train,
  idler,
  teeth: train.teeth + (idler ? counts[0]! : 0),
});

/** The most accurate train. */
export function mostAccurate(job: Job, goal: Goal, counts: readonly number[], maxPairs = 2) {
  const ratio = ratioFor(job, goal);
  let best: Found | null = null;
  for (const { pairs, idler } of shapes(job, goal, maxPairs)) {
    const t = closestTrain(ratio, counts, pairs);
    if (!t) continue;
    const gain = best ? Math.abs(best.train.ratio - ratio) - Math.abs(t.ratio - ratio) : 1;
    if (gain > 0) best = withIdler(t, idler, counts);
  }
  return best;
}

/** The lightest train that stays true for `years`. */
export function thriftiest(
  job: Job,
  goal: Goal,
  counts: readonly number[],
  years: number,
  maxPairs = 2,
) {
  const ratio = ratioFor(job, goal);
  const allowed = goal.tolerance / goal.perTurn;
  const tolerance = Number.isFinite(years) ? allowed / years / (365.25 / job.drivePeriod) : 1e-13;
  let best: Found | null = null;
  for (const { pairs, idler } of shapes(job, goal, maxPairs)) {
    const t = thriftiestTrain(ratio, tolerance, counts, pairs);
    if (!t) continue;
    const found = withIdler(t, idler, counts);
    if (!best || found.teeth < best.teeth) best = found;
  }
  return best;
}

/** The pin-and-slot setting that fits an uneven orbit best, on the steps the bench offers. */
export function bestSlot(goal: Goal): SlotSetting {
  let best = { offset: 0, direction: 0 };
  let err = Infinity;
  const direction = Math.round(goal.uneven!.perihelion);
  for (let i = 0; i <= 250; i++) {
    const slot = { offset: i * 0.002, direction };
    const e = Math.max(...unevenError(goal, slot).map(Math.abs));
    if (e < err) [err, best] = [e, slot];
  }
  return best;
}

/**
 * The goal to give the searches above. A slotted hand spends part of its tolerance on the shape of
 * the orbit, which leaves less for drift.
 */
export function allowFor(goal: Goal): Goal {
  if (!goal.uneven) return goal;
  const stray = Math.max(...unevenError(goal, bestSlot(goal)).map(Math.abs));
  return { ...goal, tolerance: goal.tolerance - stray * goal.perTurn };
}

/** Builds a found train on an empty bench and fits the hand. */
export function buildFound(found: Found, goal: Goal, idlerTeeth: number): Bench {
  let b = emptyBench();
  let at = ROOT;
  // Small drivers first against large driven wheels keeps the intermediate arbors apart.
  const drivers = [...found.train.drivers].sort((x, y) => x - y);
  const driven = [...found.train.driven].sort((x, y) => y - x);
  drivers.forEach((teeth, i) => {
    b = addWheel(b, at, teeth);
    const layer = b.arbors.find((a) => a.id === at)!.wheels.at(-1)!.layer;
    if (i === 0 && found.idler) {
      b = addMesh(b, at, layer, idlerTeeth);
      at = b.nextId - 1;
    }
    b = addMesh(b, at, layer, driven[i]!);
    at = b.nextId - 1;
  });
  return setHand(b, goal.id, at);
}
