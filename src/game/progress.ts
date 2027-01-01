/** The player's save: what they've earned, bought and built. Pure functions over plain data. */
import { PLANETS, type Planet } from '../sky/ephemeris';
import { LAYERS, MAX_ARBORS, ROOT, trainTo, type Bench, type SlotSetting } from './bench';
import { COMMISSIONS, CHAPTERS, type Chapter, type Commission } from './commissions';
import { daysBetween, type DailyCommission } from './daily';
import { PLATES, plateById } from './plates';
import type { Result } from './score';

export type Stars = [boolean, boolean, boolean];
export type OrreryBody = Planet | 'moon';

/** A train lifted from a finished commission, as [driver, driven] teeth in order. */
export interface FittedTrain {
  pairs: [number, number][];
  slot?: SlotSetting;
  years: number;
}

export interface Save {
  version: 1;
  guineas: number;
  /** Stars earned for each commission, over every attempt. */
  stars: Record<string, Stars>;
  /** The longest any machine for this commission stayed true. -1 stands for for ever. */
  bestYears: Record<string, number>;
  benches: Record<string, Bench>;
  plates: string[];
  finishes: string[];
  finish: string;
  /** Museum pieces bought, and those whose lost wheel has been worked out. */
  exhibits: string[];
  restored: string[];
  orrery: Partial<Record<OrreryBody, FittedTrain>>;
  daily: Record<string, { stars: Stars; years: number; teeth: number }>;
  hallmarks: Record<string, string>;
  settings: { sound: boolean; haptics: boolean };
  seen: string[];
}

export const FOREVER = -1;

export const newSave = (): Save => ({
  version: 1,
  guineas: 0,
  stars: {},
  bestYears: {},
  benches: {},
  plates: [PLATES[0]!.id],
  finishes: ['brass'],
  finish: 'brass',
  exhibits: [],
  restored: [],
  orrery: {},
  daily: {},
  hallmarks: {},
  settings: { sound: true, haptics: true },
  seen: [],
});

export const starCount = (stars: Stars | undefined): number => (stars ?? []).filter(Boolean).length;
export const isDone = (s: Save, id: string): boolean => starCount(s.stars[id]) > 0;
export const doneCount = (s: Save): number => COMMISSIONS.filter((c) => isDone(s, c.id)).length;
export const totalStars = (s: Save): number =>
  COMMISSIONS.reduce((n, c) => n + starCount(s.stars[c.id]), 0);
export const chapterOpen = (s: Save, c: Chapter): boolean => doneCount(s) >= c.needs;

/** The commission to suggest next: the first unfinished one in an open chapter. */
export function nextCommission(s: Save): Commission | undefined {
  const open = new Set(CHAPTERS.filter((c) => chapterOpen(s, c)).map((c) => c.id));
  return COMMISSIONS.find((c) => open.has(c.chapter) && !isDone(s, c.id));
}

export interface Rank {
  name: string;
  stars: number;
}

export const RANKS: readonly Rank[] = [
  { name: 'Apprentice', stars: 0 },
  { name: 'Improver', stars: 6 },
  { name: 'Journeyman', stars: 15 },
  { name: 'Clockmaker', stars: 30 },
  { name: 'Master clockmaker', stars: 50 },
  { name: 'Clockmaker to the Observatory', stars: 70 },
  { name: 'Keeper of the Great Year', stars: COMMISSIONS.length * 3 },
];

export function rankFor(stars: number): { rank: Rank; next: Rank | null } {
  const i = RANKS.findLastIndex((r) => stars >= r.stars);
  return { rank: RANKS[i]!, next: RANKS[i + 1] ?? null };
}

/** Every tooth count the player can cut. */
export const cuttable = (s: Save): number[] =>
  [...new Set(s.plates.flatMap((id) => [...plateById(id).counts]))].sort((a, b) => a - b);

export interface Reward {
  /** Stars earned by this machine that the player didn't have before. */
  newStars: Stars;
  guineas: number;
  /** It stayed true for longer than any earlier attempt. */
  record: boolean;
  /** The body this machine was fitted to in the grand orrery, when it's better than the old one. */
  fitted: OrreryBody | null;
}

const payFor = (c: Commission, fresh: Stars): number =>
  (fresh[0] ? c.fee : 0) +
  (fresh.filter(Boolean).length - (fresh[0] ? 1 : 0)) * Math.round(c.fee / 2);

const better = (a: number, b: number | undefined): boolean =>
  b === undefined || (b !== FOREVER && (a === FOREVER || a > b));

const savedYears = (years: number): number => (years === Infinity ? FOREVER : years);

/** Records a judged machine and pays for whatever is new about it. */
export function settleCommission(
  s: Save,
  c: Commission,
  bench: Bench,
  result: Result,
): { save: Save; reward: Reward } {
  const none: Reward = { newStars: [false, false, false], guineas: 0, record: false, fitted: null };
  const kept: Save = { ...s, benches: { ...s.benches, [c.id]: bench } };
  if (!result.accepted) return { save: kept, reward: none };

  const had = s.stars[c.id] ?? [false, false, false];
  const newStars = result.stars.map((x, i) => x && !had[i]) as Stars;
  const years = savedYears(result.years);
  const record = better(years, s.bestYears[c.id]);
  const guineas = payFor(c, newStars);

  let orrery = s.orrery;
  let fitted: OrreryBody | null = null;
  const hand = c.goals[0] && bench.hands[c.goals[0].id];
  if (c.orrery && hand) {
    // A slot with no offset is only a coupling, so it counts as a plain train.
    const slot = hand.slot?.offset ? hand.slot : undefined;
    const train: FittedTrain = { pairs: trainTo(bench, hand.arbor), slot, years };
    const old = s.orrery[c.orrery];
    // A pin and slot follows the real orbit more closely than any plain train can.
    const upgrade = !old || (!!train.slot && !old.slot);
    if (upgrade || (!!train.slot === !!old.slot && better(years, old.years))) {
      fitted = c.orrery;
      orrery = { ...orrery, [c.orrery]: train };
    }
  }

  return {
    save: {
      ...kept,
      guineas: s.guineas + guineas,
      stars: { ...s.stars, [c.id]: had.map((x, i) => x || newStars[i]!) as Stars },
      bestYears: record ? { ...s.bestYears, [c.id]: years } : s.bestYears,
      orrery,
    },
    reward: { newStars, guineas, record, fitted },
  };
}

/** The same for a daily commission, which has its own record and pays once per star per day. */
export function settleDaily(
  s: Save,
  c: DailyCommission,
  bench: Bench,
  result: Result,
): { save: Save; reward: Reward } {
  const none: Reward = { newStars: [false, false, false], guineas: 0, record: false, fitted: null };
  if (!result.accepted) return { save: s, reward: none };
  const old = s.daily[c.date];
  const had = old?.stars ?? [false, false, false];
  const newStars = result.stars.map((x, i) => x && !had[i]) as Stars;
  const guineas = payFor(c, newStars);
  const years = savedYears(result.years);
  const record = better(years, old?.years);
  return {
    save: {
      ...s,
      guineas: s.guineas + guineas,
      benches: { ...s.benches, [c.id]: bench },
      daily: {
        ...s.daily,
        [c.date]: {
          stars: had.map((x, i) => x || newStars[i]!) as Stars,
          years: record ? years : old!.years,
          teeth: Math.min(result.teeth, old?.teeth ?? Infinity),
        },
      },
    },
    reward: { newStars, guineas, record, fitted: null },
  };
}

/** Consecutive days with a finished daily, ending today or yesterday. */
export function streak(s: Save, today: string): number {
  const days = new Set(
    Object.keys(s.daily)
      .map((d) => daysBetween(d, today))
      .filter((n) => n >= 0),
  );
  let n = 0;
  let day = days.has(0) ? 0 : 1;
  while (days.has(day)) {
    n++;
    day++;
  }
  return n;
}

export interface Finish {
  id: string;
  name: string;
  price: number;
}

/** Ways to finish the metal. They change how machines look and nothing else. */
export const FINISHES: readonly Finish[] = [
  { id: 'brass', name: 'Lacquered brass', price: 0 },
  { id: 'rose', name: 'Rose gilt', price: 90 },
  { id: 'silver', name: 'Frosted silver', price: 140 },
  { id: 'blued', name: 'Blued steel', price: 200 },
  { id: 'verdigris', name: 'Two thousand years at sea', price: 280 },
];

type Shelf = 'plates' | 'finishes' | 'exhibits';

/** Buys something once. Returns null if it's already owned or costs too much. */
export function buy(s: Save, shelf: Shelf, id: string, price: number): Save | null {
  if (s[shelf].includes(id) || s.guineas < price) return null;
  return { ...s, guineas: s.guineas - price, [shelf]: [...s[shelf], id] };
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isStars = (x: unknown): x is Stars =>
  Array.isArray(x) && x.length === 3 && x.every((v) => typeof v === 'boolean');
const isTeeth = (x: unknown): x is number =>
  Number.isInteger(x) && Number(x) >= 6 && Number(x) <= 400;
const isSlot = (x: unknown): boolean =>
  x === undefined ||
  (isRecord(x) &&
    Number.isFinite(x.offset) &&
    Number(x.offset) >= 0 &&
    Number(x.offset) < 1 &&
    Number.isFinite(x.direction));

/** Checks that a bench from a file is a well-formed tree the rest of the code can rely on. */
export function isBench(x: unknown): x is Bench {
  if (!isRecord(x) || !Array.isArray(x.arbors) || !isRecord(x.hands)) return false;
  if (!Number.isInteger(x.nextId) || x.arbors.length === 0) return false;
  if (x.arbors.length > MAX_ARBORS) return false;
  const layersOf = new Map<number, Set<number>>();
  for (const [i, a] of x.arbors.entries()) {
    if (!isRecord(a) || !Number.isInteger(a.id) || !Number.isFinite(a.bearing)) return false;
    const id = a.id as number;
    if (layersOf.has(id) || id >= (x.nextId as number) || !Array.isArray(a.wheels)) return false;
    const layers = new Set<number>();
    for (const w of a.wheels) {
      if (!isRecord(w) || !isTeeth(w.teeth) || !Number.isInteger(w.layer)) return false;
      const layer = w.layer as number;
      if (layer < 0 || layer >= LAYERS || layers.has(layer)) return false;
      layers.add(layer);
    }
    if (i === 0) {
      if (id !== ROOT || a.from !== null) return false;
    } else {
      if (!isRecord(a.from)) return false;
      const layer = a.from.layer as number;
      if (!layersOf.get(a.from.arbor as number)?.has(layer) || !layers.has(layer)) return false;
    }
    layersOf.set(id, layers);
  }
  return Object.values(x.hands).every(
    (h) => isRecord(h) && layersOf.has(h.arbor as number) && isSlot(h.slot),
  );
}

/** Puts each arbor's wheels in order from the lowest up, as the rest of the code expects. */
const inOrder = (b: Bench): Bench => ({
  ...b,
  arbors: b.arbors.map((a) => ({ ...a, wheels: [...a.wheels].sort((p, q) => p.layer - q.layer) })),
});

const isFitted = (x: unknown): x is FittedTrain =>
  isRecord(x) &&
  Array.isArray(x.pairs) &&
  x.pairs.length > 0 &&
  x.pairs.length < MAX_ARBORS &&
  x.pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every(isTeeth)) &&
  Number.isFinite(x.years) &&
  isSlot(x.slot);

function pick<T>(x: unknown, ok: (v: unknown) => v is T): Record<string, T> {
  if (!isRecord(x)) return {};
  return Object.fromEntries(Object.entries(x).filter((e): e is [string, T] => ok(e[1])));
}

const strings = (x: unknown): string[] =>
  Array.isArray(x) ? [...new Set(x.filter((v) => typeof v === 'string'))] : [];
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isText = (x: unknown): x is string => typeof x === 'string';

/**
 * Reads a save from storage or an imported file. Keeps every part that makes sense and drops the
 * rest, so one damaged entry never costs someone their workshop. Null if it isn't a save at all.
 */
export function parseSave(text: string): Save | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.version !== 1) return null;
  const base = newSave();
  const known = (ids: string[], all: readonly { id: string }[]): string[] =>
    ids.filter((id) => all.some((x) => x.id === id));
  const settings = isRecord(raw.settings) ? raw.settings : {};
  const finishes = [...new Set([...base.finishes, ...known(strings(raw.finishes), FINISHES)])];
  const orrery = pick(raw.orrery, isFitted);
  const bodies: readonly string[] = [...PLANETS, 'moon'];
  return {
    version: 1,
    guineas: isNumber(raw.guineas) ? Math.max(0, Math.floor(raw.guineas)) : 0,
    stars: pick(raw.stars, isStars),
    bestYears: pick(raw.bestYears, isNumber),
    benches: Object.fromEntries(
      Object.entries(pick(raw.benches, isBench)).map(([id, b]) => [id, inOrder(b)]),
    ),
    plates: [...new Set([...base.plates, ...known(strings(raw.plates), PLATES)])],
    finishes,
    finish: isText(raw.finish) && finishes.includes(raw.finish) ? raw.finish : base.finish,
    exhibits: strings(raw.exhibits),
    restored: strings(raw.restored),
    orrery: Object.fromEntries(Object.entries(orrery).filter(([k]) => bodies.includes(k))),
    daily: pick(
      raw.daily,
      (v): v is Save['daily'][string] =>
        isRecord(v) && isStars(v.stars) && isNumber(v.years) && isNumber(v.teeth),
    ),
    hallmarks: pick(raw.hallmarks, isText),
    settings: {
      sound: settings.sound !== false,
      haptics: settings.haptics !== false,
    },
    seen: strings(raw.seen),
  };
}
