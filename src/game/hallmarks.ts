/** Hallmarks: small stamps for doing something worth remembering. */
import { PLANETS } from '../sky/ephemeris';
import { EXHIBITS } from '../museum/exhibits';
import { wheelCount, type Bench } from './bench';
import { CHAPTERS, COMMISSIONS, type Commission } from './commissions';
import { FOREVER, isDone, starCount, streak, type Save } from './progress';
import type { Result } from './score';

/** What just happened on the bench, for hallmarks that depend on one machine. */
export interface Attempt {
  commission: Commission;
  bench: Bench;
  result: Result;
  /** Years the best daily machine with two pairs would last, when this was a daily. */
  bestPair?: number;
}

export interface Hallmark {
  id: string;
  name: string;
  how: string;
  earned(s: Save, today: string, a: Attempt | null): boolean;
}

const chapterDone = (s: Save, id: string): boolean =>
  COMMISSIONS.filter((c) => c.chapter === id).every((c) => isDone(s, c.id));
/** Never going wrong doesn't count: an exact ratio is a different sort of job. */
const lasted = (s: Save, years: number): boolean =>
  [...Object.values(s.bestYears), ...Object.values(s.daily).map((d) => d.years)].some(
    (y) => y !== FOREVER && y >= years,
  );

export const HALLMARKS: readonly Hallmark[] = [
  {
    id: 'first',
    name: 'Goose saved',
    how: 'Finish your first commission.',
    earned: (s) => Object.values(s.stars).some((x) => starCount(x) > 0),
  },
  {
    id: 'three',
    name: 'Full marks',
    how: 'Earn all three stars on one commission.',
    earned: (s) => Object.values(s.stars).some((x) => starCount(x) === 3),
  },
  ...CHAPTERS.map((c) => ({
    id: `chapter-${c.id}`,
    name: c.name,
    how: `Finish every commission in “${c.name}”.`,
    earned: (s: Save) => chapterDone(s, c.id),
  })),
  {
    id: 'century',
    name: 'Centenarian',
    how: 'Build a clock that takes 100 years or more to go wrong.',
    earned: (s) => lasted(s, 100),
  },
  {
    id: 'millennium',
    name: 'Good for a thousand',
    how: 'Build a clock that takes 1,000 years or more to go wrong.',
    earned: (s) => lasted(s, 1000),
  },
  {
    id: 'deep',
    name: 'Deep time',
    how: 'Build a clock that takes 100,000 years or more to go wrong.',
    earned: (s) => lasted(s, 100000),
  },
  {
    id: 'prime',
    name: 'Prime mover',
    how: 'Deliver a machine with a wheel of 101, 103, 107, 109, 113 or 127 teeth.',
    earned: (_s, _t, a) =>
      !!a?.result.accepted &&
      a.bench.arbors.some((x) =>
        x.wheels.some((w) => [101, 103, 107, 109, 113, 127].includes(w.teeth)),
      ),
  },
  {
    id: 'baroque',
    name: 'Baroque',
    how: 'Deliver a machine with twelve wheels or more.',
    earned: (_s, _t, a) => !!a?.result.accepted && wheelCount(a.bench) >= 12,
  },
  {
    id: 'orrery',
    name: 'The whole family',
    how: 'Fit all six planets and the Moon to your grand orrery.',
    earned: (s) => PLANETS.every((p) => s.orrery[p]) && !!s.orrery.moon,
  },
  {
    id: 'kepler',
    name: 'Kepler’s apprentice',
    how: 'Fit four planets with a pin and slot.',
    earned: (s) => PLANETS.filter((p) => s.orrery[p]?.slot).length >= 4,
  },
  {
    id: 'curator',
    name: 'Curator',
    how: 'Restore every machine in the museum.',
    earned: (s) => EXHIBITS.every((e) => s.restored.includes(e.id)),
  },
  {
    id: 'daily',
    name: 'Regular hours',
    how: 'Finish the daily commission seven days running.',
    earned: (s, today) => streak(s, today) >= 7,
  },
  {
    id: 'perfect',
    name: 'Well matched',
    how: 'Make a daily machine at least as accurate as the best that two pairs can do.',
    earned: (_s, _t, a) =>
      a?.bestPair !== undefined && a.result.accepted && a.result.years >= a.bestPair * 0.999,
  },
  {
    id: 'all',
    name: 'Nothing left to fix',
    how: 'Earn every star in the campaign.',
    earned: (s) => COMMISSIONS.every((c) => starCount(s.stars[c.id]) === 3),
  },
];

/** Stamps any newly earned hallmarks and returns them. */
export function award(
  s: Save,
  today: string,
  attempt: Attempt | null,
): { save: Save; fresh: Hallmark[] } {
  const fresh = HALLMARKS.filter((h) => !s.hallmarks[h.id] && h.earned(s, today, attempt));
  if (!fresh.length) return { save: s, fresh };
  const stamps = Object.fromEntries(fresh.map((h) => [h.id, today]));
  return { save: { ...s, hallmarks: { ...s.hallmarks, ...stamps } }, fresh };
}
