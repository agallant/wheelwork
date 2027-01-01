import { applyUpdate } from '../pwa';
import { TitleGears } from './TitleGears';

export function App() {
  return (
    <>
      <main class="title">
        <div class="title-main">
          <TitleGears />
          <h1>Wheelwork</h1>
          <p class="lede">
            Cut gears that keep time with the sky, and see how many centuries pass before they’re
            wrong.
          </p>
          <p class="lede">The workshop opens soon.</p>
        </div>
        <p class="build">
          Build {__BUILD_SHA__} ({__BUILD_LABEL__})
        </p>
      </main>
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
