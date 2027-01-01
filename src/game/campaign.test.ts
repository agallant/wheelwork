import { describe, expect, it } from 'vitest';
import {
  addMesh,
  addWheel,
  arborOf,
  collisions,
  emptyBench,
  ROOT,
  setHand,
  type Bench,
} from './bench';
import { CHAPTERS, COMMISSIONS, type Commission } from './commissions';
import { plateById, PLATES } from './plates';
import { judge, unevenError, type Criterion, type Goal } from './score';
import { buildFound, mostAccurate, thriftiest, type Found } from './solver';

const yearsFor = (c: Criterion): number =>
  c.kind === 'years' ? c.years : c.kind === 'exact' ? Infinity : 0;

/** The pin-and-slot setting that fits an uneven orbit best, on the steps the bench offers. */
function bestSlot(goal: Goal) {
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

function build(c: Commission, goal: Goal, found: Found): Bench {
  const b = buildFound(found, goal, plateById(c.plate).counts[0]!);
  return c.slot ? setHand(b, goal.id, b.hands[goal.id]!.arbor, bestSlot(goal)) : b;
}

/**
 * Several dials, each with its own train from a separate wheel on the drive arbor. Which wheel
 * comes first in a train matters to the layout, so this tries the orders until nothing clashes.
 */
function buildAll(c: Commission, years: number, maxPairs = 2): Bench {
  const counts = plateById(c.plate).counts;
  const found = c.goals.map((goal) => thriftiest(c, goal, counts, years, maxPairs)!);
  let b = emptyBench();
  for (let order = 0; order < 4 ** found.length; order++) {
    b = emptyBench();
    c.goals.forEach((goal, g) => {
      const { train, idler } = found[g]!;
      const bits = Math.floor(order / 4 ** g);
      const drivers = bits & 1 ? [...train.drivers].reverse() : train.drivers;
      const driven = bits & 2 ? train.driven : [...train.driven].reverse();
      let at = ROOT;
      drivers.forEach((teeth, i) => {
        b = addWheel(b, at, teeth);
        const layer = arborOf(b, at)!.wheels.at(-1)!.layer;
        if (i === 0 && idler) {
          b = addMesh(b, at, layer, counts[0]!);
          at = b.nextId - 1;
        }
        b = addMesh(b, at, layer, driven[i]!);
        at = b.nextId - 1;
      });
      b = setHand(b, goal.id, at);
    });
    if (collisions(b).length === 0) break;
  }
  return b;
}

describe('every star can be earned with the plate the commission recommends', () => {
  const single = COMMISSIONS.filter((c) => c.goals.length === 1 && c.id !== 'year');

  it.each(single.map((c) => [c.id, c] as const))('%s', (_, c) => {
    const goal = c.goals[0]!;
    const counts = plateById(c.plate).counts;
    c.stars.forEach((star, i) => {
      // Aim at this star while still meeting the first one.
      const years = Math.max(yearsFor(c.stars[0]), yearsFor(star));
      // A slotted hand spends part of the tolerance on its shape, which leaves less for drift.
      const stray = c.slot ? 360 * Math.max(...unevenError(goal, bestSlot(goal)).map(Math.abs)) : 0;
      const aim = { ...goal, tolerance: goal.tolerance - stray };
      const found = thriftiest(c, aim, counts, years) ?? mostAccurate(c, aim, counts)!;
      const r = judge(c, build(c, goal, found));
      expect(r.clash).toBe(false);
      expect(r.stars[i]).toBe(true);
    });
  });

  it('year, which needs three pairs and an idler', () => {
    const c = COMMISSIONS.find((x) => x.id === 'year')!;
    const found: Found = {
      train: {
        drivers: [10, 10, 10],
        driven: [69, 63, 84],
        ratio: 1000 / (63 * 69 * 84),
        teeth: 246,
      },
      idler: true,
      teeth: 256,
    };
    expect(judge(c, build(c, c.goals[0]!, found)).stars).toEqual([true, false, true]);
    found.train = { drivers: [10, 10, 11], driven: [62, 72, 90], ratio: 0, teeth: 255 };
    expect(judge(c, build(c, c.goals[0]!, found)).stars[1]).toBe(true);
  });

  it.each(['harbour', 'antikythera'])('%s, with several dials', (id) => {
    const c = COMMISSIONS.find((x) => x.id === id)!;
    const light = judge(c, buildAll(c, yearsFor(c.stars[0])));
    expect(light).toMatchObject({ clash: false, accepted: true });
    expect(light.stars[2]).toBe(true);
    // The Moon of the Antikythera mechanism needs a third pair to be this accurate.
    const accurate = judge(c, buildAll(c, yearsFor(c.stars[1]), 3));
    expect(accurate).toMatchObject({ clash: false, accepted: true });
    expect(accurate.stars[1]).toBe(true);
  });

  it('school, by branching off the hour hand', () => {
    const c = COMMISSIONS.find((x) => x.id === 'school')!;
    let b = addWheel(emptyBench(), ROOT, 12);
    b = addMesh(b, ROOT, 0, 48); // arbor 1
    b = addWheel(b, 1, 12);
    b = addMesh(b, 1, 1, 36); // arbor 2: the hour hand
    b = addWheel(b, 2, 12);
    b = addMesh(b, 2, 2, 12); // arbor 3: an idler
    b = addMesh(b, 3, 2, 24); // arbor 4: the railway hand
    b = setHand(setHand(b, 'hour', 2), 'rail', 4);
    expect(judge(c, b)).toMatchObject({ teeth: 156, clash: false, stars: [true, true, true] });
  });
});

describe('the campaign hangs together', () => {
  it('has unique ids and known chapters, in chapter order', () => {
    expect(new Set(COMMISSIONS.map((c) => c.id)).size).toBe(COMMISSIONS.length);
    const order = COMMISSIONS.map((c) => CHAPTERS.findIndex((h) => h.id === c.chapter));
    expect(order.every((x, i) => x >= 0 && (i === 0 || x >= order[i - 1]!))).toBe(true);
  });

  it('opens every chapter before it runs out of earlier work', () => {
    for (const h of CHAPTERS) {
      const first = COMMISSIONS.findIndex((c) => c.chapter === h.id);
      expect(h.needs).toBeLessThanOrEqual(first);
    }
  });

  it('pays enough, at one star each, to buy every plate by the time it is needed', () => {
    for (const plate of PLATES) {
      const first = COMMISSIONS.findIndex((c) => {
        if (c.goals.length > 1) return false;
        // Needed once a cheaper plate can't even satisfy the patron.
        const cheaper = PLATES[PLATES.indexOf(plate) - 1];
        const pairs = c.id === 'year' ? 3 : 2;
        const need = yearsFor(c.stars[0]);
        return (
          cheaper &&
          c.plate === plate.id &&
          !thriftiest(c, c.goals[0]!, cheaper.counts.slice(0, 60), need, pairs)
        );
      });
      if (first < 0) continue;
      const earned = COMMISSIONS.slice(0, first).reduce((sum, c) => sum + c.fee, 0);
      const spent = PLATES.slice(0, PLATES.indexOf(plate) + 1).reduce((s, p) => s + p.price, 0);
      expect(earned).toBeGreaterThanOrEqual(spent);
    }
  });
});
