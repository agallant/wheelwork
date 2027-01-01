import { useMemo, useState } from 'preact/hooks';
import { bestFractions, primeFactors, shortlist, type Fraction } from '../../core/approx';
import { targetRate, type Job } from '../../game/score';
import type { CommissionGoal } from '../../game/commissions';
import { figures, number, years } from '../format';
import { Sheet } from '../Sheet';

interface Props {
  job: Job & { goals: readonly CommissionGoal[]; note: string };
  counts: readonly number[];
  onClose(): void;
}

/** The train ratio the goal needs, which on an arm isn't the same as the hand's speed. */
function trainRatio(job: Job, goal: CommissionGoal): number {
  const t = targetRate(job, goal);
  return job.arm ? 1 - (goal.direction === 'opposite' ? -t : t) : t;
}

/** The clockmaker's notebook: the lesson, and Brocot's ladder of ever closer fractions. */
export function Notebook({ job, counts, onClose }: Props) {
  const [which, setWhich] = useState(0);
  const goal = job.goals[which]!;
  const target = trainRatio(job, goal);
  const ladder = useMemo(
    () =>
      shortlist(
        bestFractions(target, job.arm ? 400000 : 30000).filter((f) => f.n > 0),
        target,
      ),
    [target, job.arm],
  );
  const largest = counts.at(-1) ?? 0;

  const lasts = (f: Fraction): number => {
    const gap = Math.abs(f.n / f.d - target);
    if (gap < 1e-13) return Infinity;
    return goal.tolerance / goal.perTurn / (gap * (365.25 / job.drivePeriod));
  };

  return (
    <Sheet title="Notebook" onClose={onClose} kind="paper">
      <p class="note">{job.note}</p>
      {job.goals.length > 1 && (
        <div class="chips" role="group" aria-label="Dial">
          {job.goals.map((g, i) => (
            <button key={g.id} class="chip" aria-pressed={i === which} onClick={() => setWhich(i)}>
              {g.label}
            </button>
          ))}
        </div>
      )}
      <p>
        {job.arm ? 'The train on the arm must run at ' : 'The hand must turn '}
        <strong>{figures(target, 8)}</strong>
        {job.arm ? ' times the speed of the fixed wheel.' : ' times for each turn of the drive.'}
      </p>
      <p class="hint">
        These fractions get closer and closer. Multiply the driving wheels to get the top and the
        driven wheels to get the bottom, or multiply both by the same number first.
      </p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Fraction</th>
              <th scope="col">Stays true</th>
              <th scope="col">Made from</th>
            </tr>
          </thead>
          <tbody>
            {ladder.map((f) => (
              <tr key={`${f.n}/${f.d}`}>
                <td>
                  {number(f.n)}/{number(f.d)}
                </td>
                <td>{years(lasts(f))}</td>
                <td>
                  <Factors n={f.n} largest={largest} /> / <Factors n={f.d} largest={largest} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="hint">
        <s>Struck out</s> primes are bigger than any wheel you can cut, so those fractions are out
        of reach for now.
      </p>
    </Sheet>
  );
}

function Factors({ n, largest }: { n: number; largest: number }) {
  const primes = primeFactors(n);
  if (!primes.length) return <>1</>;
  return (
    <>
      {primes.map((p, i) => (
        <span key={i}>
          {i > 0 && '·'}
          {p > largest ? <s>{p}</s> : p}
        </span>
      ))}
    </>
  );
}
