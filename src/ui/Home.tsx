import { dailyCommission } from '../game/daily';
import { HALLMARKS } from '../game/hallmarks';
import { nextCommission, rankFor, starCount, streak, totalStars } from '../game/progress';
import { CHAPTERS, COMMISSIONS } from '../game/commissions';
import { EXHIBITS } from '../museum/exhibits';
import { canStore, go, save, today } from '../state';
import { StarRow } from './icons';
import { Purse } from './Page';
import { TitleGears } from './TitleGears';

/** The workshop: where you are, what's waiting, and the way to everywhere else. */
export function Home() {
  const s = save.value;
  const stars = totalStars(s);
  const { rank, next: nextRank } = rankFor(stars);
  const next = nextCommission(s);
  const daily = dailyCommission(today.value);
  const dailyStars = s.daily[today.value]?.stars;
  const run = streak(s, today.value);
  const chapter = next && CHAPTERS.find((c) => c.id === next.chapter)!;
  const fitted = Object.keys(s.orrery).length;

  return (
    <main class="home">
      <header class="home-top">
        <div>
          <h1>Wheelwork</h1>
          <p class="rank">
            {rank.name}
            {nextRank && (
              <span>
                {' '}
                · {nextRank.stars - stars} stars to {nextRank.name}
              </span>
            )}
          </p>
        </div>
        <Purse />
      </header>

      <TitleGears />

      <div class="home-cards">
        {next ? (
          <button class="card paper" onClick={() => go(`bench/${next.id}`)}>
            <span class="card-kind">{chapter!.name}</span>
            <span class="card-title">{next.title}</span>
            <span class="card-text">{next.patron}</span>
            <span class="btn primary">
              {stars ? 'Open the letter' : 'Start your first commission'}
            </span>
          </button>
        ) : (
          <button class="card paper" onClick={() => go('commissions')}>
            <span class="card-title">Every patron is satisfied</span>
            <span class="card-text">
              {COMMISSIONS.length * 3 - stars
                ? `There are ${COMMISSIONS.length * 3 - stars} stars left to win.`
                : 'And every star is yours.'}
            </span>
          </button>
        )}

        <button class="card" onClick={() => go('daily')}>
          <span class="card-kind">Today’s commission</span>
          <span class="card-title">{daily.title}</span>
          <StarRow stars={dailyStars ?? [false, false, false]} />
          <span class="card-text">
            {run > 1
              ? `${run} days in a row`
              : dailyStars
                ? 'Done for today'
                : 'One rack of wheels, everyone gets the same'}
          </span>
        </button>

        <nav class="shelves" aria-label="Workshop">
          <button onClick={() => go('commissions')}>
            Commissions
            <small>
              {COMMISSIONS.filter((c) => starCount(s.stars[c.id])).length} of {COMMISSIONS.length}
            </small>
          </button>
          <button onClick={() => go('orrery')}>
            Grand orrery
            <small>{fitted} of 7 fitted</small>
          </button>
          <button onClick={() => go('museum')}>
            Museum
            <small>
              {s.restored.length} of {EXHIBITS.length} restored
            </small>
          </button>
          <button onClick={() => go('shop')}>
            Shop
            <small>Plates and finishes</small>
          </button>
          <button onClick={() => go('hallmarks')}>
            Hallmarks
            <small>
              {Object.keys(s.hallmarks).length} of {HALLMARKS.length}
            </small>
          </button>
          <button onClick={() => go('settings')}>
            Settings
            <small>Sound, backup</small>
          </button>
        </nav>
        {!canStore.value && (
          <p class="warning">
            This browser isn’t letting Wheelwork store anything, so your progress will be lost when
            you close it.
          </p>
        )}
      </div>
    </main>
  );
}
