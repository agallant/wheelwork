import type { Commission } from '../game/commissions';
import { save } from '../state';
import { plateById } from '../game/plates';
import { criterion } from './format';
import { Guineas } from './icons';
import { Sheet } from './Sheet';

/** A patron's letter, with the terms of the job underneath. */
export function Letter({ commission: c, onClose }: { commission: Commission; onClose(): void }) {
  const owned = save.value.plates.includes(c.plate) || c.chapter === 'daily';
  const unit = c.goals[0]!.unit;
  return (
    <Sheet title={c.title} onClose={onClose} kind="paper">
      <p class="letter">{c.letter}</p>
      <p class="signed">{c.patron}</p>
      <dl class="terms">
        <dt>You’re given</dt>
        <dd>{c.drive}</dd>
        <dt>The fee</dt>
        <dd>
          <Guineas n={c.fee} /> for the first star and half as much for each of the others
        </dd>
        <dt>To earn stars</dt>
        <dd>
          <ol>
            {c.stars.map((s, i) => (
              <li key={i}>{criterion(s, unit)}</li>
            ))}
          </ol>
        </dd>
      </dl>
      {!owned && (
        <p class="hint">
          Some of these stars need wheels your plates can’t cut. The {plateById(c.plate).name} in
          the shop can.
        </p>
      )}
      <button class="btn primary wide" onClick={onClose}>
        To the bench
      </button>
    </Sheet>
  );
}
