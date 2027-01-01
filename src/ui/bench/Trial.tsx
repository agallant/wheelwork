import { useEffect, useRef, useState } from 'preact/hooks';
import type { Commission } from '../../game/commissions';
import type { Hallmark } from '../../game/hallmarks';
import type { Reward } from '../../game/progress';
import { meets, type GoalResult, type Result } from '../../game/score';
import { sound } from '../../audio';
import { Dial } from '../Dial';
import { criterion, number, years } from '../format';
import { Guineas, Icon, StarRow } from '../icons';
import { reducedMotion } from '../motion';

export interface Outcome {
  result: Result;
  reward: Reward;
  fresh: Hallmark[];
}

interface Props {
  commission: Commission;
  outcome: Outcome;
  /** Told how hard to drive the machine behind the overlay: 1 is the usual gentle pace. */
  onRush(factor: number): void;
  onBack(): void;
  /** Present when there is another commission to go to. */
  onNext?(): void;
  /** Extra line under the verdict, such as a daily's share button. */
  extra?: preact.ComponentChildren;
}

/** A machine that never goes wrong is stopped here. Nobody's going to check. */
const LONG_ENOUGH = 1_000_000;

/** The Test of Time: the years race by until a hand is wrong, and then the patron decides. */
export function Trial(props: Props) {
  const { commission, outcome, onRush } = props;
  const { result } = outcome;
  const end = Math.min(result.years, LONG_ENOUGH);
  const still = reducedMotion.value;
  const [elapsed, setElapsed] = useState(still ? end : 0);
  const [done, setDone] = useState(still);
  const turn = useRef(0);
  const frame = useRef(0);

  useEffect(() => {
    if (done) {
      onRush(0);
      if (result.years < LONG_ENOUGH) sound.fail();
      return;
    }
    const length = 2200 + Math.min(4200, Math.log10(1 + end) * 800);
    // Every second feels faster than the last, so a long-lived clock builds up speed.
    const bend = Math.log(end + 1) * 1.1 + 1.5;
    let start = 0;
    let lastTick = 0;
    const loop = (now: number): void => {
      start ||= now;
      const k = Math.min(1, (now - start) / length);
      turn.current = k * length * 0.00022;
      setElapsed((end * (Math.exp(bend * k) - 1)) / (Math.exp(bend) - 1));
      onRush(2 + k * 7);
      if (now - lastTick > 200 - k * 130) {
        lastTick = now;
        sound.tick();
      }
      if (k < 1) frame.current = requestAnimationFrame(loop);
      else setDone(true);
    };
    frame.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame.current);
  }, [done]);

  const skip = (): void => {
    cancelAnimationFrame(frame.current);
    setElapsed(end);
    setDone(true);
  };
  // Reduce Motion can be switched on halfway through.
  useEffect(() => {
    if (still && !done) skip();
  }, [still]);

  const truth = turn.current;
  return (
    <div class="trial">
      <div class="trial-dials" data-count={commission.goals.length}>
        {result.goals.map((g) => {
          const face = commission.goals.find((c) => c.id === g.goal.id)!.face;
          // A hand that's never right has nothing to do with the years: show how far it strays.
          const gone = g.years === 0 && g.stray ? g.stray : g.drift * elapsed;
          const out = gone / g.goal.perTurn;
          return (
            <figure key={g.goal.id}>
              <Dial
                face={face}
                truth={truth}
                hand={truth + Math.max(-0.5, Math.min(0.5, out))}
                label={`${g.goal.label}: ${verdict(g)}`}
              />
              <figcaption>{g.goal.label}</figcaption>
            </figure>
          );
        })}
      </div>
      {done ? (
        <Verdict {...props} />
      ) : (
        <div class="trial-count">
          <p class="year-count">{number(Math.floor(elapsed))}</p>
          <p>years and still right</p>
          <button class="btn" onClick={skip}>
            Skip to the end
          </button>
        </div>
      )}
    </div>
  );
}

function verdict(g: GoalResult): string {
  if (g.status === 'no-hand') return 'no hand fitted';
  if (g.status === 'wrong-way') return 'turns backwards';
  if (g.years === 0) return 'never right';
  return g.years === Infinity ? 'right for ever' : `right for ${years(g.years)}`;
}

function story(result: Result): string {
  if (result.years === Infinity) return 'It will never be wrong.';
  const worst = result.goals.reduce((a, b) => (b.years < a.years ? b : a));
  const { goal, drift } = worst;
  const by = `${goal.tolerance} ${goal.tolerance === 1 ? goal.unit.replace(/s$/, '') : goal.unit}`;
  const hand = `“${goal.label}”`;
  if (worst.years === 0) return `${hand} strays more than ${by} within a single orbit.`;
  return `After that, ${hand} is ${by} ${drift > 0 ? 'fast' : 'slow'}.`;
}

const PRAISE = [
  'It works, and I’m obliged to you.',
  'That’s a handsome piece of work.',
  'I have never seen better. I’ll be telling everyone.',
];

function Verdict({ commission, outcome, onBack, onNext, extra }: Props) {
  const { result, reward, fresh } = outcome;
  const heading = useRef<HTMLHeadingElement>(null);
  const won = result.stars.filter(Boolean).length;
  const unit = commission.goals[0]!.unit;

  useEffect(() => {
    heading.current?.focus();
    const timers = result.stars.map((on, i) =>
      on ? window.setTimeout(() => sound.star(i), 250 + i * 320) : 0,
    );
    if (reward.guineas) timers.push(window.setTimeout(() => sound.coins(), 1250));
    return () => timers.forEach((t) => clearTimeout(t));
  }, []);

  return (
    <div class="verdict">
      <h2 ref={heading} tabIndex={-1}>
        {result.years === Infinity
          ? 'True for ever'
          : result.years === 0
            ? 'Never quite right'
            : `True for ${years(result.years)}`}
      </h2>
      <p>{story(result)}</p>
      <ul class="criteria">
        {commission.stars.map((c, i) => {
          const met = result.stars[i]!;
          // A light machine that doesn't work still shows which part was fine.
          const close = !met && meets(c, result);
          return (
            <li key={i} class={met ? 'met' : ''} style={{ animationDelay: `${0.25 + i * 0.32}s` }}>
              <StarRow stars={[met]} say={false} />
              <span>
                {criterion(c, unit)}
                {c.kind === 'teeth' && <em> You used {result.teeth}.</em>}
                <span class="sr">
                  {met ? ' Earned.' : close ? ' Met, but the patron refused.' : ' Not earned.'}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {result.accepted ? (
        <blockquote>
          {PRAISE[won - 1]} <cite>{commission.patron}</cite>
        </blockquote>
      ) : (
        <p>The patron won’t pay for this one. Your machine is still on the bench.</p>
      )}
      <ul class="spoils">
        {reward.guineas > 0 && (
          <li>
            <Guineas n={reward.guineas} /> earned
          </li>
        )}
        {reward.fitted && (
          <li>
            <Icon name="gear" /> Fitted to your grand orrery
          </li>
        )}
        {fresh.map((h) => (
          <li key={h.id}>
            <Icon name="tick" /> Hallmark: {h.name}
          </li>
        ))}
      </ul>
      {extra}
      <div class="row">
        <button class={`btn ${result.accepted && onNext ? '' : 'primary'}`} onClick={onBack}>
          Back to the bench
        </button>
        {result.accepted && onNext && (
          <button class="btn primary" onClick={onNext}>
            Next commission
          </button>
        )}
      </div>
    </div>
  );
}
