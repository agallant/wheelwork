import { describe, expect, it } from 'vitest';
import { closestTrain } from '../core/approx';
import { addMesh, addWheel, emptyBench, MAX_ARBORS, ROOT, setHand, type Bench } from './bench';
import { commissionById, COMMISSIONS } from './commissions';
import { BODIES, dailyCommission, dateKey, daysBetween } from './daily';
import { award } from './hallmarks';
import {
  buy,
  cuttable,
  FOREVER,
  isBench,
  newSave,
  nextCommission,
  parseSave,
  rankFor,
  RANKS,
  settleCommission,
  settleDaily,
  streak,
  type Save,
} from './progress';
import { judge } from './score';
import { bestSlot, buildFound } from './solver';

const spit = commissionById('spit')!;
const pair = (a: number, b: number, goal = 'spit') =>
  setHand(addMesh(emptyBench(a), ROOT, 0, b), goal, 1);
const deliver = (s: Save, a: number, b: number) => {
  const bench = pair(a, b);
  return settleCommission(s, spit, bench, judge(spit, bench));
};

describe('getting paid', () => {
  it('pays for each star once, however many machines it takes', () => {
    const first = deliver(newSave(), 40, 80);
    expect(first.reward).toMatchObject({
      newStars: [true, false, false],
      guineas: 12,
      record: true,
    });
    const second = deliver(first.save, 12, 24);
    expect(second.reward).toMatchObject({
      newStars: [false, true, true],
      guineas: 12,
      record: false,
    });
    const third = deliver(second.save, 12, 24);
    expect(third.reward.guineas).toBe(0);
    expect(third.save.guineas).toBe(24);
    expect(third.save.bestYears.spit).toBe(FOREVER);
  });

  it('keeps the work on a rejected machine but pays nothing', () => {
    const r = deliver(newSave(), 12, 30);
    expect(r.save.guineas).toBe(0);
    expect(r.save.stars).toEqual({});
    expect(r.save.benches.spit).toBeDefined();
  });

  it('fits planets to the orrery, and only replaces them with something better', () => {
    const mars = commissionById('mars')!;
    const train = (drivers: number[], driven: number[]) =>
      buildFound(
        { train: { drivers, driven, ratio: 0, teeth: 0 }, idler: false, teeth: 0 },
        mars.goals[0]!,
        12,
      );
    const good = train([15, 33], [19, 49]);
    const a = settleCommission(newSave(), mars, good, judge(mars, good));
    expect(a.reward.fitted).toBe('mars');
    const worse = train([11, 29], [24, 25]);
    const b = settleCommission(a.save, mars, worse, judge(mars, worse));
    expect(b.reward.fitted).toBeNull();
    expect(b.save.orrery.mars).toEqual(a.save.orrery.mars);
    const best = train([35, 35], [48, 48]);
    expect(settleCommission(b.save, mars, best, judge(mars, best)).reward.fitted).toBe('mars');
  });

  it('wants a hand on something that was built, not on the drive arbor', () => {
    for (const id of ['paradox', 'sun']) {
      const c = commissionById(id)!;
      const goal = c.goals[0]!;
      const bare = setHand(emptyBench(), goal.id, ROOT, c.slot ? bestSlot(goal) : undefined);
      const r = judge(c, bare);
      expect(r.goals[0]!.status).toBe('no-hand');
      expect(r.stars).toEqual([false, false, false]);
    }
  });

  it('sells each thing once, and never on credit', () => {
    const rich = { ...newSave(), guineas: 100 };
    const s = buy(rich, 'plates', 'hindley', 60)!;
    expect(s.guineas).toBe(40);
    expect(cuttable(s)).toContain(59);
    expect(buy(s, 'plates', 'hindley', 0)).toBeNull();
    expect(buy(s, 'plates', 'ramsden', 320)).toBeNull();
  });

  it('suggests the next commission and ranks by stars', () => {
    expect(nextCommission(newSave())!.id).toBe('spit');
    expect(nextCommission(deliver(newSave(), 12, 24).save)!.id).toBe('sign');
    expect(rankFor(0).rank.name).toBe('Apprentice');
    expect(rankFor(COMMISSIONS.length * 3)).toEqual({ rank: RANKS.at(-1), next: null });
  });
});

describe('saving', () => {
  it('survives a round trip', () => {
    const s = deliver(newSave(), 12, 24).save;
    expect(parseSave(JSON.stringify(s))).toEqual(JSON.parse(JSON.stringify(s)));
  });

  it('keeps the biggest bench that can be built, and its train', () => {
    const mars = commissionById('mars')!;
    let b: Bench = { ...emptyBench(12) };
    for (let i = 0; i < MAX_ARBORS + 5; i++) b = addMesh(b, b.arbors.at(-1)!.id, 0, 12);
    expect(b.arbors.length).toBe(MAX_ARBORS);
    expect(addMesh(b, ROOT, 0, 12)).toBe(b);
    b = setHand(b, mars.goals[0]!.id, b.arbors.at(-1)!.id);
    const won = { ...judge(mars, b), accepted: true };
    const { save } = settleCommission(newSave(), mars, b, won);
    const back = parseSave(JSON.stringify(save))!;
    expect(back.benches.mars).toEqual(JSON.parse(JSON.stringify(b)));
    expect(back.orrery.mars!.pairs.length).toBe(MAX_ARBORS - 1);
  });

  it('puts wheels back in order, so that new ones go on the right layer', () => {
    const b = addWheel(emptyBench(12), ROOT, 14);
    const mixed = structuredClone(b);
    mixed.arbors[0]!.wheels.reverse();
    const back = parseSave(JSON.stringify({ ...newSave(), benches: { spit: mixed } }))!;
    expect(back.benches.spit).toEqual(b);
    expect(isBench(addWheel(back.benches.spit!, ROOT, 16))).toBe(true);
  });

  it('rejects files that are not saves', () => {
    for (const x of ['', '{', 'null', '[]', '{"version":9}', '"hello"']) {
      expect(parseSave(x)).toBeNull();
    }
  });

  it('keeps the good parts of a damaged save', () => {
    const s = JSON.parse(JSON.stringify(deliver(newSave(), 12, 24).save));
    s.benches.bad = { arbors: [{ id: 3 }], hands: {}, nextId: 1 };
    s.stars.bad = [1, 2];
    s.guineas = 'lots';
    s.plates = ['village', 'golden'];
    s.finish = 'unpaid';
    const back = parseSave(JSON.stringify(s))!;
    expect(Object.keys(back.benches)).toEqual(['spit']);
    expect(Object.keys(back.stars)).toEqual(['spit']);
    expect(back).toMatchObject({ guineas: 0, plates: ['village'], finish: 'brass' });
  });

  it('only accepts benches that form a proper tree', () => {
    const good = pair(12, 24);
    expect(isBench(good)).toBe(true);
    const broken = (edit: (b: typeof good) => void): boolean => {
      const b = structuredClone(good);
      edit(b);
      return isBench(b);
    };
    expect(broken((b) => (b.arbors[1]!.from = { arbor: 1, layer: 0 }))).toBe(false);
    expect(broken((b) => (b.arbors[1]!.from = { arbor: 0, layer: 3 }))).toBe(false);
    expect(broken((b) => (b.arbors[1]!.wheels[0]!.teeth = -4))).toBe(false);
    expect(broken((b) => (b.hands.spit!.arbor = 7))).toBe(false);
    expect(broken((b) => b.arbors.reverse())).toBe(false);
  });
});

describe('daily commission', () => {
  const dates = Array.from({ length: 120 }, (_, i) =>
    new Date(Date.UTC(2027, 0, 1 + i * 3)).toISOString().slice(0, 10),
  );

  it('is the same every time for the same date', () => {
    expect(dailyCommission('2027-03-09')).toEqual(dailyCommission('2027-03-09'));
  });

  it('can always be finished accurately with two pairs from its own rack', () => {
    for (const date of dates) {
      const c = dailyCommission(date);
      const goal = c.goals[0]!;
      const target = c.drivePeriod / goal.period;
      const best = closestTrain(target, c.rack, 2)!;
      const bench = buildFound({ train: best, idler: false, teeth: best.teeth }, goal, 12);
      const r = judge(c, bench);
      expect(r.clash).toBe(false);
      expect(r.stars.slice(0, 2)).toEqual([true, true]);
    }
  });

  it('shows every body once before any comes round again', () => {
    const titles = Array.from(
      { length: BODIES.length },
      (_, i) =>
        dailyCommission(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)).title,
    );
    expect(new Set(titles).size).toBe(BODIES.length);
  });

  it('counts a streak that ends today or yesterday', () => {
    const entry = {
      stars: [true, false, false] as [boolean, boolean, boolean],
      years: 1,
      teeth: 1,
    };
    const s: Save = {
      ...newSave(),
      daily: { '2027-02-27': entry, '2027-02-28': entry, '2027-03-01': entry, '2027-02-20': entry },
    };
    expect(streak(s, '2027-03-01')).toBe(3);
    expect(streak(s, '2027-03-02')).toBe(3);
    expect(streak(s, '2027-03-03')).toBe(0);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
    expect(dateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
  });

  it('records stars and hallmarks', () => {
    const c = dailyCommission('2027-01-01');
    const best = closestTrain(c.drivePeriod / c.goals[0]!.period, c.rack, 2)!;
    const bench = buildFound({ train: best, idler: false, teeth: 0 }, c.goals[0]!, 12);
    const result = judge(c, bench);
    const { save } = settleDaily(newSave(), c, bench, result);
    expect(save.guineas).toBe(45);
    const attempt = { commission: c, bench, result, bestPair: c.bestYears };
    const { fresh, save: stamped } = award(save, c.date, attempt);
    expect(fresh.map((h) => h.id)).toContain('perfect');
    expect(award(stamped, c.date, attempt).fresh).toEqual([]);
    // A daily machine counts towards the hallmarks for lasting, unless it's exact.
    const lasting = (years: number): string[] => {
      const daily = { [c.date]: { ...save.daily[c.date]!, years } };
      return award({ ...newSave(), daily }, c.date, null).fresh.map((h) => h.id);
    };
    expect(lasting(1500)).toEqual(['century', 'millennium']);
    expect(lasting(FOREVER)).toEqual([]);
  });
});

it('a bench can hold a wheel on every layer and no more', () => {
  let b = emptyBench();
  for (let i = 0; i < 9; i++) b = addWheel(b, ROOT, 12);
  expect(b.arbors[0]!.wheels.length).toBe(6);
});
