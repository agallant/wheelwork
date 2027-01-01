import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { CHAPTERS, commissionById } from '../game/commissions';
import { chapterOpen, nextCommission } from '../game/progress';
import { applyUpdate } from '../pwa';
import { go, route, save } from '../state';
import { BenchScreen } from './bench/BenchScreen';
import { Commissions } from './Commissions';
import { Daily } from './Daily';
import { Hallmarks } from './Hallmarks';
import { Home } from './Home';
import { EXHIBITS } from '../museum/exhibits';
import { ExhibitScreen, Museum } from './Museum';
import { OrreryScreen } from './OrreryScreen';
import { Settings } from './Settings';
import { Shop } from './Shop';

function screen(path: readonly string[]): ComponentChildren {
  const [name, id] = path;
  switch (name) {
    case 'commissions':
      return <Commissions />;
    case 'bench': {
      const c = commissionById(id ?? '');
      const open = CHAPTERS.some((h) => h.id === c?.chapter && chapterOpen(save.value, h));
      if (!c || !open) return <Commissions />;
      const next = nextCommission(save.value);
      return (
        <BenchScreen
          key={c.id}
          commission={c}
          onNext={next && next.id !== c.id ? () => go(`bench/${next.id}`) : undefined}
        />
      );
    }
    case 'orrery':
      return <OrreryScreen />;
    case 'museum': {
      const exhibit = EXHIBITS.find((e) => e.id === id);
      return exhibit ? <ExhibitScreen key={exhibit.id} exhibit={exhibit} /> : <Museum />;
    }
    case 'daily':
      return <Daily />;
    case 'shop':
      return <Shop />;
    case 'hallmarks':
      return <Hallmarks />;
    case 'settings':
      return <Settings />;
    default:
      return <Home />;
  }
}

export function App() {
  const path = route.value;
  const arrived = useRef(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    // The button that led here is gone, so carry keyboards and screen readers on to the new screen.
    const main = document.querySelector('main');
    if (arrived.current && main) {
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
    }
    arrived.current = true;
  }, [path.join('/')]);
  return (
    <>
      {screen(path)}
      <UpdateToast />
    </>
  );
}

function UpdateToast() {
  const apply = applyUpdate.value;
  return (
    <div role="status">
      {apply && (
        <div class="toast">
          <span>A new version is ready.</span>
          <button class="btn primary" onClick={apply}>
            Reload
          </button>
        </div>
      )}
    </div>
  );
}
