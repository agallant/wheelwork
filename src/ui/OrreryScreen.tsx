import { useEffect, useRef, useState } from 'preact/hooks';
import { CHAPTERS, COMMISSIONS } from '../game/commissions';
import { chapterOpen, doneCount, FOREVER, type OrreryBody } from '../game/progress';
import { lap, OrreryScene } from '../orrery/scene';
import type { Fitting } from '../orrery/build';
import { calendar, jdFromDate } from '../sky/ephemeris';
import { go, save } from '../state';
import { years } from './format';
import { Icon } from './icons';
import { reducedMotion } from './motion';
import { Stage, type Show, type StageHandle } from './Stage';

export const NAMES: Record<OrreryBody, string> = {
  mercury: 'Mercury',
  venus: 'Venus',
  earth: 'Earth',
  moon: 'Moon',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
};
const ORDER: readonly OrreryBody[] = [
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
];

const SPEEDS = [
  { name: 'Still', days: 0 },
  { name: 'Day', days: 1 },
  { name: 'Week', days: 7 },
  { name: 'Month', days: 30.44 },
  { name: 'Year', days: 365.25 },
] as const;

/** The planetary tables behind the real sky are good between these years. */
const FIRST = jdFromDate(new Date(Date.UTC(1600, 0, 1)));
const LAST = jdFromDate(new Date(Date.UTC(2399, 11, 31, 12)));
const clamp = (jd: number): number => Math.min(LAST, Math.max(FIRST, jd));

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const dateText = (jd: number): string => {
  const { year, month, day } = calendar(jd);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};
const dateInput = (jd: number): string => {
  const { year, month, day } = calendar(jd);
  return [String(year).padStart(4, '0'), month, day]
    .map((x) => String(x).padStart(2, '0'))
    .join('-');
};

interface Row {
  body: OrreryBody;
  error: number;
}

/** The grand orrery: every planet driven by a train the player built. */
export function OrreryScreen() {
  const s = save.value;
  const [speed, setSpeed] = useState(reducedMotion.peek() ? 0 : 2);
  const [jd, setJd] = useState(() => jdFromDate(new Date()));
  const [rows, setRows] = useState<Row[]>([]);
  const [left, setLeft] = useState<OrreryBody[]>([]);
  const [drifted, setDrifted] = useState(0);
  const [flat, setFlat] = useState(false);
  /** What's in the date box while someone is using it. */
  const [draft, setDraft] = useState<string | null>(null);
  const stage = useRef<StageHandle | null>(null);
  const show = useRef<Show | null>(null);
  const machine = useRef<OrreryScene | null>(null);
  const rate = useRef<number>(SPEEDS[2].days);
  rate.current = SPEEDS[speed]!.days;

  const report = (): void => {
    const m = machine.current;
    if (!m) return;
    setJd(m.jd);
    setDrifted(Math.abs(m.jd - m.epoch) / 365.25);
    setRows(m.orrery.fittings.map((f) => ({ body: f.body, error: m.error(f) })));
  };

  const assemble = (epoch: number): void => {
    const handle = stage.current;
    if (!handle) return;
    const m = new OrreryScene(handle.renderer, save.peek().orrery, save.peek().finish, epoch);
    machine.current = m;
    setLeft(m.orrery.left);
    let held: Fitting | null = null;
    let since = 0;
    show.current = {
      parts: m.parts,
      focus: m.focus,
      frame(dt) {
        if (held || !rate.current) return false;
        const next = clamp(m.jd + dt * rate.current);
        m.pose(next);
        if (next === LAST) setSpeed(0);
        since += dt;
        if (since > 0.2) {
          since = 0;
          report();
        }
        return true;
      },
      grab(ray) {
        held = m.grab(ray);
        return !!held;
      },
      drag(ray) {
        if (!held) return;
        m.pose(clamp(m.push(held, ray, lap[held.body])));
        report();
        handle.invalidate();
      },
      release() {
        held = null;
      },
    };
    report();
    handle.invalidate();
  };

  const ready = (handle: StageHandle): void => {
    stage.current = handle;
    handle.camera.maxDistance = 2400;
    assemble(jdFromDate(new Date()));
    handle.reframe(true);
  };

  useEffect(() => {
    if (machine.current) assemble(machine.current.jd);
  }, [s.orrery, s.finish]);

  useEffect(() => {
    if (reducedMotion.value) setSpeed(0);
  }, [reducedMotion.value]);

  // While it runs, the numbers only change a few times a second. Catch up when it stops.
  useEffect(() => {
    if (!speed) report();
  }, [speed]);

  const turnTo = (to: number): void => {
    machine.current?.pose(clamp(to));
    report();
    stage.current?.invalidate();
  };

  const fitted = ORDER.filter((b) => s.orrery[b]);
  const measured = fitted.filter((b) => s.orrery[b]!.years !== FOREVER);
  const weakest = measured.reduce<OrreryBody | null>(
    (w, b) => (w && s.orrery[w]!.years <= s.orrery[b]!.years ? w : b),
    null,
  );

  return (
    <main class="bench orrery">
      <div class="bench-stage">
        <Stage
          onReady={ready}
          onFail={() => setFlat(true)}
          show={show}
          pitch={0.62}
          label="Your grand orrery: the planets circling the Sun on brass arms, driven by your gear trains"
          fallback={<p>This device can’t draw the orrery in 3D. Your trains are listed below.</p>}
        />
      </div>
      <header class="bar">
        <button class="icon-btn" aria-label="Back to the workshop" onClick={() => go('')}>
          <Icon name="back" />
        </button>
        <h1>Grand orrery</h1>
      </header>
      <section class="panel" aria-label="Orrery controls">
        {!flat && (
          <>
            <div class="orrery-date">
              <p class="orrery-day">{dateText(jd)}</p>
              <label>
                <span class="sr">Turn the machine to a date</span>
                <input
                  type="date"
                  min="1600-01-01"
                  max="2399-12-31"
                  value={draft ?? dateInput(jd)}
                  onFocus={() => setDraft(dateInput(jd))}
                  onInput={(e) => {
                    // A year arrives a digit at a time, so "2030" starts out as the year 2.
                    const text = e.currentTarget.value;
                    setDraft(text);
                    const t = jdFromDate(new Date(`${text}T12:00:00Z`));
                    if (t >= FIRST && t <= LAST) turnTo(t);
                  }}
                  onBlur={() => setDraft(null)}
                />
              </label>
            </div>

            <div class="speeds" role="group" aria-label="Time that passes each second">
              {SPEEDS.map((x, i) => (
                <button key={x.name} aria-pressed={speed === i} onClick={() => setSpeed(i)}>
                  {x.name}
                </button>
              ))}
            </div>
            <p class="hint">
              {SPEEDS[speed]!.days
                ? `Each second is a ${SPEEDS[speed]!.name.toLowerCase()}.`
                : 'The machine is at rest.'}{' '}
              Push any planet round by hand and the rest follow. Green lamps mark where the real
              ones are.
            </p>
          </>
        )}

        <ul class="bodies">
          {ORDER.map((b) => (
            <Body
              key={b}
              body={b}
              error={rows.find((r) => r.body === b)?.error}
              left={left.includes(b)}
            />
          ))}
        </ul>

        {drifted > 1 && (
          <button class="btn" onClick={() => machine.current && assemble(machine.current.jd)}>
            Set the planets by the sky again
          </button>
        )}
        {drifted > 1 && fitted.some((b) => !s.orrery[b]!.slot) && (
          <p class="hint">
            Real planets hurry when they’re near the Sun and dawdle when they’re far from it. A
            plain train can’t, so it wanders a few degrees even when its period is right. A pin and
            slot keeps up.
          </p>
        )}
        {weakest && (
          <p class="hint">
            {NAMES[weakest]} is your weakest train: true for {years(s.orrery[weakest]!.years)}. A
            better machine replaces it here as soon as you deliver one.
          </p>
        )}
      </section>
    </main>
  );
}

/** One row: how far the machine is from the sky, or how to get this planet. */
function Body({ body, error, left }: { body: OrreryBody; error?: number; left: boolean }) {
  const s = save.value;
  const train = s.orrery[body];
  const jobs = COMMISSIONS.filter((c) => c.orrery === body);
  const open = jobs.filter((c) =>
    chapterOpen(
      s,
      CHAPTERS.find((x) => x.id === c.chapter)!,
    ),
  );
  const job = open.at(train ? -1 : 0);
  const off = Math.abs(error ?? 0);
  const needs = Math.min(
    ...jobs.map((c) => CHAPTERS.find((x) => x.id === c.chapter)!.needs - doneCount(s)),
  );
  return (
    <li>
      <span class={`globe ${body}`} />
      <span class="body-name">{NAMES[body]}</span>
      {left ? (
        <span class="body-note">This train is too bulky for the frame</span>
      ) : train && error === undefined ? (
        <span class="body-note">
          Fitted, true {train.years === FOREVER ? '' : 'for '}
          {years(train.years)}
        </span>
      ) : error === undefined ? (
        <span class="body-note">
          {job
            ? 'Not fitted yet'
            : `Opens after ${needs} more ${needs === 1 ? 'commission' : 'commissions'}`}
        </span>
      ) : (
        <span class={off < 2 ? 'body-off ok' : off < 10 ? 'body-off' : 'body-off far'}>
          {off < 0.05 ? 'spot on' : `${off.toFixed(1)}° ${error > 0 ? 'ahead' : 'behind'}`}
        </span>
      )}
      {job && (
        <button
          class="btn"
          aria-label={`${train ? 'Improve' : 'Build'} the train for ${NAMES[body]}`}
          onClick={() => go(`bench/${job.id}`)}
        >
          {train ? 'Improve' : 'Build'}
        </button>
      )}
    </li>
  );
}
