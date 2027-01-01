import { CHAPTERS, COMMISSIONS } from '../game/commissions';
import { chapterOpen, doneCount, nextCommission } from '../game/progress';
import { go, save } from '../state';
import { years } from './format';
import { StarRow } from './icons';
import { Page } from './Page';

export function Commissions() {
  const s = save.value;
  const done = doneCount(s);
  const next = nextCommission(s);
  return (
    <Page title="Commissions">
      {CHAPTERS.map((chapter) => {
        const open = chapterOpen(s, chapter);
        const left = chapter.needs - done;
        return (
          <section key={chapter.id} class={open ? 'chapter' : 'chapter shut'}>
            <h2>{chapter.name}</h2>
            <p>
              {open
                ? chapter.intro
                : `Opens after ${left} more ${left === 1 ? 'commission' : 'commissions'}.`}
            </p>
            {open && (
              <ul class="jobs">
                {COMMISSIONS.filter((c) => c.chapter === chapter.id).map((c) => (
                  <li key={c.id}>
                    <button
                      class={c.id === next?.id ? 'job next' : 'job'}
                      onClick={() => go(`bench/${c.id}`)}
                    >
                      <span class="job-title">{c.title}</span>
                      <span class="job-patron">{c.patron}</span>
                      <StarRow stars={s.stars[c.id] ?? [false, false, false]} />
                      {s.bestYears[c.id] !== undefined && (
                        <span class="job-best">True {years(s.bestYears[c.id]!)}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </Page>
  );
}
