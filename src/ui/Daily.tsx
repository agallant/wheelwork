import { useState } from 'preact/hooks';
import { dailyCommission, type DailyCommission } from '../game/daily';
import { streak, type Save } from '../game/progress';
import { today } from '../state';
import { BenchScreen } from './bench/BenchScreen';
import { years } from './format';

/** The daily commission is played on the ordinary bench, with a result to share at the end. */
export function Daily() {
  // Someone still working at midnight gets to finish.
  const [date] = useState(() => today.peek());
  const c = dailyCommission(date);
  return <BenchScreen key={date} commission={c} extra={(s) => <Share commission={c} save={s} />} />;
}

function summary(c: DailyCommission, s: Save): string {
  const d = s.daily[c.date];
  if (!d) return '';
  const stars = d.stars.map((x) => (x ? '★' : '☆')).join('');
  const lasted = d.years === -1 ? 'true for ever' : `true for ${years(d.years)}`;
  return `Wheelwork ${c.date}\n${c.title} ${stars}\n${lasted} · ${d.teeth} teeth`;
}

function Share({ commission: c, save: s }: { commission: DailyCommission; save: Save }) {
  const [said, setSaid] = useState('');
  const d = s.daily[c.date];
  if (!d) return null;
  const run = streak(s, c.date);
  const share = async (): Promise<void> => {
    const text = `${summary(c, s)}\n${location.origin}${import.meta.env.BASE_URL}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setSaid('Copied.');
      }
    } catch (e) {
      // Closing the share panel isn't a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setSaid('Couldn’t share from here.');
    }
  };
  return (
    <div class="daily-extra">
      <p>
        The best machine this rack can make with two pairs lasts {years(c.bestYears)}.
        {run > 1 && ` You’ve finished ${run} days in a row.`}
      </p>
      <button class="btn" onClick={() => void share()}>
        Share your result
      </button>
      <span role="status">{said}</span>
    </div>
  );
}
