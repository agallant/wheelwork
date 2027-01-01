import { useEffect, useRef, useState } from 'preact/hooks';
import { award, type Hallmark } from '../game/hallmarks';
import { buy } from '../game/progress';
import { EXHIBITS, type Exhibit } from '../museum/exhibits';
import { exhibitView, type ExhibitView } from '../museum/scene';
import { sound } from '../audio';
import { go, save, today } from '../state';
import { ToothStrip } from './bench/ToothStrip';
import { Icon } from './icons';
import { reducedMotion } from './motion';
import { Page } from './Page';
import { Price } from './Shop';
import { Stage, type Show, type StageHandle } from './Stage';

/** The museum's catalogue. */
export function Museum() {
  const s = save.value;
  const purchase = (e: Exhibit): void => {
    const after = buy(s, 'exhibits', e.id, e.price);
    if (!after) return;
    save.value = after;
    sound.coins();
    go(`museum/${e.id}`);
  };
  return (
    <Page
      title="Museum"
      lede="Machines that changed what gears could do. Each one comes to you with a wheel missing. Work out how many teeth it had, and the machine runs again."
    >
      <ul class="exhibits">
        {EXHIBITS.map((e) => {
          const owned = s.exhibits.includes(e.id);
          const restored = s.restored.includes(e.id);
          return (
            <li key={e.id}>
              <p class="exhibit-when">{e.when}</p>
              <h2>{e.name}</h2>
              <p>{e.story[0]}</p>
              {owned ? (
                <button
                  class={restored ? 'btn' : 'btn primary'}
                  onClick={() => go(`museum/${e.id}`)}
                >
                  {restored ? 'See it running' : 'Restore it'}
                </button>
              ) : (
                <Price owned={false} price={e.price} name={e.name} onBuy={() => purchase(e)} />
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

const PACE = [
  { name: 'Still', k: 0 },
  { name: 'Slow', k: 0.3 },
  { name: 'Steady', k: 1 },
  { name: 'Fast', k: 4 },
] as const;

/** One machine, with its story and its lost wheel. */
export function ExhibitScreen({ exhibit: e }: { exhibit: Exhibit }) {
  const s = save.value;
  const owned = s.exhibits.includes(e.id);
  const restored = s.restored.includes(e.id);
  const [fitted, setFitted] = useState(restored ? e.answer : e.blank);
  const [teeth, setTeeth] = useState(fitted);
  const [pace, setPace] = useState(reducedMotion.peek() ? 0 : 2);
  const [tried, setTried] = useState(false);
  const [fresh, setFresh] = useState<Hallmark[]>([]);
  const stage = useRef<StageHandle | null>(null);
  const show = useRef<Show | null>(null);
  const turns = useRef(0);
  const k = useRef(1);
  k.current = PACE[pace]!.k;

  useEffect(() => {
    if (!owned) go('museum');
  }, [owned]);

  // Another tab may have restored it.
  useEffect(() => {
    if (restored) setFitted(e.answer);
  }, [restored]);
  useEffect(() => {
    if (reducedMotion.value) setPace(0);
  }, [reducedMotion.value]);

  const build = (): void => {
    const handle = stage.current;
    if (!handle) return;
    const view: ExhibitView = exhibitView(
      handle.renderer,
      e.id,
      fitted,
      save.peek().finish,
      !restored,
    );
    view.pose(turns.current);
    show.current = {
      parts: view.parts,
      focus: view.focus,
      frame(dt) {
        if (!k.current) return false;
        turns.current += dt * e.speed * k.current;
        view.pose(turns.current);
        return true;
      },
    };
    handle.invalidate();
  };
  const ready = (handle: StageHandle): void => {
    stage.current = handle;
    handle.camera.maxDistance = 2400;
    build();
    handle.reframe(true);
  };
  useEffect(build, [fitted, restored]);

  const fit = (): void => {
    setFitted(teeth);
    setTried(true);
    if (teeth !== e.answer) {
      sound.jam();
      return;
    }
    const mended = { ...save.value, restored: [...new Set([...save.value.restored, e.id])] };
    const after = award(mended, today.value, null);
    save.value = after.save;
    setFresh(after.fresh);
    sound.star(2);
  };

  const counts = useRef(Array.from({ length: e.to - e.from + 1 }, (_, i) => e.from + i)).current;
  if (!owned) return null;
  return (
    <main class="bench exhibit">
      <div class="bench-stage">
        <Stage
          onReady={ready}
          show={show}
          pitch={e.id === 'huygens' ? 0.62 : 1.05}
          label={`${e.name}, running`}
          fallback={<p>This device can’t draw the machine in 3D. You can still restore it.</p>}
        />
      </div>
      <header class="bar">
        <button class="icon-btn" aria-label="Back to the museum" onClick={() => go('museum')}>
          <Icon name="back" />
        </button>
        <h1>{e.name}</h1>
      </header>
      <section class="panel" aria-label="About this machine">
        {restored ? (
          <p class="found" role="status">
            <strong>Restored.</strong> {e.found}
            {fresh.map((h) => ` Hallmark: ${h.name}.`)}
          </p>
        ) : (
          <>
            <p>{e.clue}</p>
            <ToothStrip counts={counts} value={teeth} onPick={setTeeth} />
            <button class="btn primary" disabled={tried && teeth === fitted} onClick={fit}>
              Fit a wheel of {teeth}
            </button>
            <p class={tried ? 'coach problem' : 'coach'} role="status">
              {tried ? e.wrong(fitted) : 'The green wheel is only a blank to hold its place.'}
            </p>
          </>
        )}
        <dl class="readouts">
          {e.readouts(fitted).map((r) => (
            <div key={r.label}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
        <div class="speeds" role="group" aria-label="Speed">
          {PACE.map((p, i) => (
            <button key={p.name} aria-pressed={pace === i} onClick={() => setPace(i)}>
              {p.name}
            </button>
          ))}
        </div>
        <p class="exhibit-when">{e.when}</p>
        {e.story.map((t) => (
          <p key={t}>{t}</p>
        ))}
      </section>
    </main>
  );
}
