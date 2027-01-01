import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  addMesh,
  addWheel,
  arborOf,
  collisions,
  emptyBench,
  freeLayer,
  rateOf,
  removeArbor,
  removeWheel,
  ROOT,
  setHand,
  setTeeth,
  tidy,
  totalTeeth,
  wheelOn,
  type Bench,
  type SlotSetting,
} from '../../game/bench';
import type { Commission, CommissionGoal } from '../../game/commissions';
import { award } from '../../game/hallmarks';
import { cuttable, settleCommission, settleDaily, type Save } from '../../game/progress';
import type { DailyCommission } from '../../game/daily';
import { judge, targetRate, type Result } from '../../game/score';
import { neg, toNumber, toString } from '../../core/rational';
import { sound } from '../../audio';
import { go, save, today } from '../../state';
import { criterion, period } from '../format';
import { Icon, StarRow } from '../icons';
import { Letter } from '../Letter';
import { Stage, type Show, type StageHandle } from '../Stage';
import { CutSheet } from './CutSheet';
import { Notebook } from './Notebook';
import { BenchShow, type Selection } from './show';
import { SlotPanel } from './SlotPanel';
import { ToothStrip } from './ToothStrip';
import { Trial, type Outcome } from './Trial';
import { PlanView } from './PlanView';

interface Props {
  commission: Commission | DailyCommission;
  onNext?(): void;
  /** Extra content for the verdict. */
  extra?(save: Save): preact.ComponentChildren;
}

const isDaily = (c: Commission | DailyCommission): c is DailyCommission => 'rack' in c;

/** The bench: where machines get built, tested and delivered. */
export function BenchScreen({ commission, onNext, extra }: Props) {
  const c = commission;
  const counts = useMemo(
    () => (isDaily(c) ? c.rack : cuttable(save.peek())),
    [c, save.value.plates.length],
  );
  const [bench, setBench] = useState<Bench>(() => save.peek().benches[c.id] ?? emptyBench());
  const [history, setHistory] = useState<Bench[]>([]);
  const [selected, setSelected] = useState<Selection | null>({ arbor: ROOT, layer: null });
  const [open, setOpen] = useState<'letter' | 'notebook' | 'cut' | null>(
    save.peek().benches[c.id] ? null : 'letter',
  );
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [problem, setProblem] = useState('');

  const stage = useRef<StageHandle | null>(null);
  const show = useRef<Show | null>(null);
  const bs = useRef<BenchShow | null>(null);
  const latest = useRef({ bench, selected });
  latest.current = { bench, selected };

  const change = (next: Bench, keepUndo = true): void => {
    if (next === bench) return;
    if (keepUndo) setHistory((h) => [...h.slice(-60), latest.current.bench]);
    setBench(next);
    setProblem('');
  };

  // Keep the picture and the saved bench in step with the state.
  useEffect(() => {
    bs.current?.set(bench, selected);
  }, [bench, selected]);
  useEffect(() => {
    if (bench === save.peek().benches[c.id]) return;
    save.value = { ...save.peek(), benches: { ...save.peek().benches, [c.id]: bench } };
  }, [bench]);
  // The same commission can be open in another tab. Take on what was built there, with a way back.
  const stored = save.value.benches[c.id];
  useEffect(() => {
    const mine = latest.current.bench;
    // While someone drags a slider, this can be an earlier save of our own.
    if (stored !== save.peek().benches[c.id]) return;
    if (!stored || stored === mine || JSON.stringify(stored) === JSON.stringify(mine)) return;
    setHistory((h) => [...h.slice(-60), mine]);
    setBench(stored);
    setSelected((s) => (s && arborOf(stored, s.arbor) ? { arbor: s.arbor, layer: null } : null));
    setProblem('');
  }, [stored]);
  useEffect(() => {
    stage.current?.reframe();
  }, [bench.arbors.length, totalTeeth(bench)]);

  const ready = (handle: StageHandle): void => {
    stage.current = handle;
    bs.current = new BenchShow(handle, !!c.arm, save.peek().finish, {
      select: (s) => {
        setSelected(s);
        if (s) sound.tick();
      },
      moved: (b) => change(b),
    });
    show.current = bs.current;
    bs.current.set(latest.current.bench, latest.current.selected);
    handle.reframe(true);
  };

  const arbor = selected ? arborOf(bench, selected.arbor) : undefined;
  const wheel = selected && selected.layer !== null ? wheelOn(arbor, selected.layer) : undefined;
  const closest = (n: number): number =>
    counts.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));

  const pickTeeth = (teeth: number): void => {
    if (!arbor || !selected || selected.layer === null) return;
    change(setTeeth(bench, arbor.id, selected.layer, teeth));
    sound.tick();
  };
  const fix = (): void => {
    if (!arbor) return;
    const layer = freeLayer(arbor);
    const teeth = closest(arbor.wheels.length || arbor.id === ROOT ? 20 : 40);
    if (layer === null) return;
    change(addWheel(bench, arbor.id, teeth));
    setSelected({ arbor: arbor.id, layer });
    sound.place(teeth);
  };
  const mesh = (): void => {
    if (!arbor || !wheel) return;
    const teeth = closest(wheel.teeth < 30 ? wheel.teeth * 2 : wheel.teeth / 2);
    const next = addMesh(bench, arbor.id, wheel.layer, teeth);
    if (next === bench) {
      setProblem('The bench is full. Take something off it first.');
      sound.jam();
      return;
    }
    change(next);
    setSelected({ arbor: bench.nextId, layer: wheel.layer });
    sound.place(teeth);
  };
  const discard = (): void => {
    if (!arbor) return;
    const next = wheel ? removeWheel(bench, arbor.id, wheel.layer) : removeArbor(bench, arbor.id);
    change(next);
    const left = arborOf(next, arbor.id);
    setSelected(
      left
        ? { arbor: left.id, layer: left.wheels.at(-1)?.layer ?? null }
        : { arbor: arbor.from?.arbor ?? ROOT, layer: arbor.from?.layer ?? null },
    );
    sound.remove();
  };
  const fit = (goal: CommissionGoal): void => {
    if (!arbor) return;
    const on = bench.hands[goal.id]?.arbor === arbor.id;
    const slot: SlotSetting | undefined = c.slot
      ? (bench.hands[goal.id]?.slot ?? { offset: 0, direction: 0 })
      : undefined;
    change(setHand(bench, goal.id, on ? null : arbor.id, slot));
    sound.place(60);
  };
  const undo = (): void => {
    const back = history.at(-1);
    if (!back) return;
    setHistory(history.slice(0, -1));
    setBench(back);
    if (selected && !arborOf(back, selected.arbor)) setSelected({ arbor: ROOT, layer: null });
    setProblem('');
  };

  const test = (): void => {
    const result = judge(c, bench);
    const trouble = whatsWrong(c, result);
    if (trouble) {
      setProblem(trouble);
      sound.jam();
      return;
    }
    const settled = isDaily(c)
      ? settleDaily(save.value, c, bench, result)
      : settleCommission(save.value, c, bench, result);
    const { save: stamped, fresh } = award(settled.save, today.value, {
      commission: c,
      bench,
      result,
      bestPair: isDaily(c) ? c.bestYears : undefined,
    });
    save.value = stamped;
    setSelected(null);
    setOutcome({ result, reward: settled.reward, fresh });
  };

  const back = (): void => {
    setOutcome(null);
    if (bs.current) {
      bs.current.rush = 1;
      bs.current.paused = false;
    }
    stage.current?.invalidate();
  };

  const teeth = totalTeeth(bench);
  const slotGoal = c.slot ? c.goals.find((g) => bench.hands[g.id]?.slot) : undefined;

  return (
    <main class={`bench ${outcome ? 'testing' : ''}`}>
      <div class="bench-stage">
        <Stage
          onReady={ready}
          show={show}
          pitch={1.15}
          label="Your machine on the bench"
          fallback={<PlanView bench={bench} selected={selected} onSelect={setSelected} />}
        />
      </div>

      <header class="bar" inert={!!outcome}>
        <button
          class="icon-btn"
          aria-label="Leave the bench"
          onClick={() => go(isDaily(c) ? '' : 'commissions')}
        >
          <Icon name="back" />
        </button>
        <h1>{c.title}</h1>
        <button class="icon-btn" aria-label="Undo" disabled={!history.length} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button class="icon-btn" aria-label="Read the letter" onClick={() => setOpen('letter')}>
          <Icon name="letter" />
        </button>
        <button class="icon-btn" aria-label="Open the notebook" onClick={() => setOpen('notebook')}>
          <Icon name="book" />
        </button>
      </header>

      <section class="panel" aria-label="Workbench" inert={!!outcome}>
        <Goals commission={c} bench={bench} />
        <Train bench={bench} selected={selected} onSelect={setSelected} />

        {arbor && wheel && <ToothStrip counts={counts} value={wheel.teeth} onPick={pickTeeth} />}

        {arbor ? (
          <div class="tools">
            <button class="tool" disabled={!wheel} onClick={mesh}>
              <Icon name="mesh" />
              Mesh a wheel
            </button>
            <button class="tool" disabled={freeLayer(arbor) === null} onClick={fix}>
              <Icon name="stack" />
              {arbor.wheels.length ? 'Fix a second' : 'Fix a wheel'}
            </button>
            {c.goals.map((g) => (
              <button
                key={g.id}
                class="tool"
                aria-pressed={bench.hands[g.id]?.arbor === arbor.id}
                disabled={arbor.id === ROOT}
                onClick={() => fit(g)}
              >
                <Icon name="hand" />
                {c.goals.length > 1 ? g.label : 'Fit the hand'}
              </button>
            ))}
            <button class="tool" disabled={!arbor.wheels.length} onClick={discard}>
              <Icon name="bin" />
              Remove
            </button>
          </div>
        ) : (
          <p class="hint">Tap a wheel, or one of the numbers above, to work on it.</p>
        )}

        {slotGoal && (
          <SlotPanel
            goal={slotGoal}
            slot={bench.hands[slotGoal.id]!.slot!}
            onChange={(slot) =>
              change(setHand(bench, slotGoal.id, bench.hands[slotGoal.id]!.arbor, slot), false)
            }
          />
        )}

        <p class={problem ? 'coach problem' : 'coach'} role="status">
          {problem || coach(c, bench, selected)}
        </p>

        <div class="deliver">
          <span class="brass-used">
            <strong>{teeth}</strong> teeth
          </span>
          {collisions(bench).length > 0 && (
            <button class="btn" onClick={() => change(tidy(bench, 200))}>
              Untangle
            </button>
          )}
          <button class="btn primary" onClick={test}>
            Test of Time
          </button>
        </div>
        {bench.arbors.length > 1 && (
          <button class="btn quiet" onClick={() => setOpen('cut')}>
            Cut or print this machine
          </button>
        )}
      </section>

      {outcome && (
        <Trial
          commission={c}
          outcome={outcome}
          onRush={(k) => {
            if (!bs.current) return;
            bs.current.rush = k;
            bs.current.paused = k === 0;
          }}
          onBack={back}
          onNext={onNext}
          extra={extra?.(save.value)}
        />
      )}
      {open === 'letter' && <Letter commission={c} onClose={() => setOpen(null)} />}
      {open === 'cut' && (
        <CutSheet bench={bench} name={c.id} arm={!!c.arm} onClose={() => setOpen(null)} />
      )}
      {open === 'notebook' && <Notebook job={c} counts={counts} onClose={() => setOpen(null)} />}
    </main>
  );
}

/** Why a machine isn't ready to be tested, or an empty string when it is. */
function whatsWrong(c: Commission, r: Result): string {
  if (r.clash) return 'Something is jammed. Swing the red arbors apart, or untangle the bench.';
  for (const g of r.goals) {
    if (g.status === 'no-hand') {
      return c.goals.length > 1
        ? `No arbor carries the hand for “${g.goal.label}” yet.`
        : 'There’s no hand on the machine yet. Choose an arbor and fit it.';
    }
    if (g.status === 'wrong-way') {
      return c.arm
        ? `“${g.goal.label}” turns the wrong way. Make the train a little ${g.goal.direction === 'same' ? 'slower' : 'faster'}.`
        : `“${g.goal.label}” turns backwards. Add one more mesh to flip it.`;
    }
  }
  return '';
}

/** A line of advice for the next step, for anyone who's stuck. */
function coach(c: Commission, b: Bench, s: Selection | null): string {
  const root = b.arbors[0]!;
  if (!root.wheels.length) return 'Start on the drive arbor: fix a wheel to it.';
  if (b.arbors.length === 1) {
    return s?.layer === null || s?.layer === undefined
      ? 'Choose the wheel on the drive arbor.'
      : 'Now mesh another wheel with it.';
  }
  if (c.goals.some((g) => !b.hands[g.id])) {
    return 'Choose the arbor that should carry the hand, and fit it.';
  }
  if (c.chapter !== 'village') return '';
  const r = judge(c, b);
  if (r.stars[0]) return 'That’s the right speed. Put it through the Test of Time.';
  return 'Compare the two speeds at the top, and change the teeth until they match.';
}

function Goals({ commission: c, bench }: { commission: Commission; bench: Bench }) {
  const stars = save.value.stars[c.id] ?? save.value.daily[(c as DailyCommission).date]?.stars;
  return (
    <div class="goals">
      {c.goals.map((g) => {
        const target = targetRate(c, g);
        const hand = bench.hands[g.id];
        const rate = hand ? rateOf(bench, hand.arbor, c.arm) : null;
        const speed = rate ? toNumber(rate) : 0;
        const asRatio = !!g.exact;
        const want = asRatio ? ratio(g.exact![0], g.exact![1]) : period(g.period);
        const way =
          g.direction !== 'any' && speed !== 0 && speed < 0 !== (g.direction === 'opposite');
        const size = rate && rate.n < 0n ? neg(rate) : rate;
        const got = !size
          ? 'no hand'
          : (way ? 'backwards, ' : '') + (asRatio ? toString(size) : period(c.drivePeriod / speed));
        const close =
          rate && !way && target
            ? Math.abs(Math.abs(speed) / target - 1) < 0.001
            : rate && speed === 0;
        return (
          <dl key={g.id} class={close ? 'goal close' : 'goal'}>
            <dt>{g.label}</dt>
            <dd>
              <span class="want">
                <span class="sr">Wanted: </span>
                {want}
              </span>
              <span class="got">
                <span class="sr">Yours: </span>
                {got}
              </span>
            </dd>
          </dl>
        );
      })}
      <details class="stars-wanted">
        <summary>
          <StarRow stars={stars ?? [false, false, false]} />
          <span>What earns a star</span>
        </summary>
        <ul>
          {c.stars.map((s, i) => (
            <li key={i}>{criterion(s, c.goals[0]!.unit)}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

const ratio = (n: number, d: number): string =>
  n === 0 ? 'standing still' : d === 1 ? `${n}` : `${n}/${d}`;

/** The train written out as numbers, arbor by arbor. Also the way in for keyboards and screen readers. */
function Train({
  bench,
  selected,
  onSelect,
}: {
  bench: Bench;
  selected: Selection | null;
  onSelect(s: Selection): void;
}) {
  const clashing = new Set(collisions(bench).flat());
  return (
    <ol class="train" aria-label="Arbors">
      {bench.arbors.map((a, i) => {
        const name = a.id === ROOT ? 'Drive' : `Arbor ${i}`;
        const hand = Object.values(bench.hands).some((h) => h.arbor === a.id);
        const here = selected?.arbor === a.id;
        return (
          <li key={a.id} class={`${here ? 'here' : ''} ${clashing.has(a.id) ? 'clash' : ''}`}>
            <span class="arbor-name">
              {name}
              {hand && <Icon name="hand" />}
            </span>
            <span class="wheels">
              {a.wheels.length === 0 && (
                <button
                  aria-pressed={here}
                  aria-label={`${name}, empty`}
                  onClick={() => onSelect({ arbor: a.id, layer: null })}
                >
                  –
                </button>
              )}
              {a.wheels.map((w) => (
                <button
                  key={w.layer}
                  aria-pressed={here && selected.layer === w.layer}
                  aria-label={`${name}, wheel of ${w.teeth} teeth${hand ? ', carries a hand' : ''}`}
                  onClick={() => onSelect({ arbor: a.id, layer: w.layer })}
                >
                  {w.teeth}
                </button>
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
