/**
 * Prints what is possible for each commission, for choosing star thresholds.
 *
 *   npx rolldown scripts/stars.ts --file /tmp/stars.mjs && node /tmp/stars.mjs
 */
import { COMMISSIONS } from '../src/game/commissions';
import { PLATES } from '../src/game/plates';
import { allowFor, mostAccurate, thriftiest, type Found } from '../src/game/solver';
import { targetRate } from '../src/game/score';

const show = (f: Found | null): string =>
  f
    ? `${f.train.drivers.join('·')}/${f.train.driven.join('·')}${f.idler ? '+i' : ''}=${f.teeth}t`
    : '-';

for (const c of COMMISSIONS) {
  if (c.goals.length > 1) continue;
  const g = allowFor(c.goals[0]!);
  const first = c.stars[0];
  const need = first.kind === 'years' ? first.years : Infinity;
  const second = c.stars[1];
  console.log(
    `\n${c.id} [${c.plate}] ${JSON.stringify(c.stars.map((s) => Object.values(s).join(' ')))}`,
  );
  for (const p of PLATES) {
    const pairs = c.id === 'year' ? 3 : 2;
    const counts = pairs === 3 && p.id !== 'village' ? p.counts.filter((n) => n <= 72) : p.counts;
    const best = mostAccurate(c, g, counts, pairs);
    const target = targetRate(c, g);
    const ratio = best ? (c.arm ? Math.abs(1 - best.train.ratio) : best.train.ratio) : 0;
    const yrs = g.tolerance / g.perTurn / (Math.abs(ratio - target) * (365.25 / c.drivePeriod));
    console.log(
      `  ${p.id.padEnd(8)} best ${yrs.toFixed(1)}y ${show(best)} | min★1 ${show(thriftiest(c, g, counts, need, pairs))}` +
        (second.kind === 'years'
          ? ` | min★2 ${show(thriftiest(c, g, counts, second.years, pairs))}`
          : ''),
    );
  }
}
