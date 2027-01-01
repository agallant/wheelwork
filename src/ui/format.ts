import { FOREVER } from '../game/progress';
import type { Criterion } from '../game/score';

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
export const number = (n: number): string => whole.format(n);

/** A stretch of time as someone would say it. Takes Infinity, or -1 from a save, for for ever. */
export function years(y: number): string {
  if (y === Infinity || y === FOREVER) return 'for ever';
  if (y >= 1e6) return `${(y / 1e6).toFixed(1)} million years`;
  if (y >= 10) return `${number(Math.floor(y))} years`;
  if (y >= 2) return `${Math.floor(y * 10) / 10} years`;
  const days = y * 365.25;
  if (days >= 2) return `${number(Math.floor(days))} days`;
  const hours = days * 24;
  return hours >= 2 ? `${number(Math.floor(hours))} hours` : 'less than two hours';
}

/** A number to so many significant figures, without any zeros left over after the point. */
export const figures = (x: number, n: number): string => String(Number(x.toPrecision(n)));

/** How long one turn takes, with enough figures to compare two nearly equal speeds. */
export function period(days: number): string {
  const d = Math.abs(days);
  if (!Number.isFinite(d)) return 'never turns';
  const fig = (x: number): string => figures(x, 7);
  if (d >= 3650) return `${fig(d / 365.25)} years`;
  if (d >= 1) return `${fig(d)} ${d === 1 ? 'day' : 'days'}`;
  if (d * 24 >= 1) return `${fig(d * 24)} ${d * 24 === 1 ? 'hour' : 'hours'}`;
  if (d * 1440 >= 1) return `${fig(d * 1440)} min`;
  return `${fig(d * 86400)} s`;
}

export function criterion(c: Criterion, unit = 'degrees'): string {
  switch (c.kind) {
    case 'exact':
      return 'Turns at exactly the right speed';
    case 'years':
      return `Stays true for ${years(c.years)}`;
    case 'fit':
      return `Follows the orbit to within ${c.max} ${unit}`;
    case 'teeth':
      return `Uses ${c.max} teeth of brass or fewer`;
  }
}
