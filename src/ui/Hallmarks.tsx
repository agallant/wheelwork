import { HALLMARKS } from '../game/hallmarks';
import { RANKS, rankFor, totalStars } from '../game/progress';
import { save } from '../state';
import { Page } from './Page';

export function Hallmarks() {
  const s = save.value;
  const stars = totalStars(s);
  const { rank } = rankFor(stars);
  return (
    <Page title="Hallmarks">
      <section class="chapter">
        <h2>{rank.name}</h2>
        <ol class="ranks">
          {RANKS.map((r) => (
            <li
              key={r.name}
              class={stars >= r.stars ? 'met' : ''}
              aria-current={r === rank || undefined}
            >
              {r.name} <small>{r.stars} stars</small>
            </li>
          ))}
        </ol>
      </section>
      <section class="chapter">
        <h2>Stamps</h2>
        <ul class="hallmarks">
          {HALLMARKS.map((h) => (
            <li key={h.id} class={s.hallmarks[h.id] ? 'met' : ''}>
              <span class="stamp" aria-hidden="true">
                {h.name.replace(/^The /, '').charAt(0).toUpperCase()}
              </span>
              <h3>{h.name}</h3>
              <p>{h.how}</p>
              {s.hallmarks[h.id] ? (
                <small>Struck {s.hallmarks[h.id]}</small>
              ) : (
                <small>Not yet</small>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
