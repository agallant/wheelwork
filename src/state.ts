/** App-wide state: the save, which is written to the device on every change, and the screen. */
import { computed, effect, signal } from '@preact/signals';
import { dateKey } from './game/daily';
import { newSave, parseSave, type Save } from './game/progress';

const KEY = 'wheelwork';

/** True while the only copy of a save that can't be read is the one in storage. */
let guarded = false;

function load(): Save {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return newSave();
    const save = parseSave(text);
    if (save) return save;
    // Something is there but can't be read. Keep a copy before starting again.
    guarded = true;
    localStorage.setItem(`${KEY}-unreadable`, text);
    guarded = false;
  } catch {
    // Storage is blocked, so this visit won't be remembered.
  }
  return newSave();
}

export const save = signal<Save>(load());
/** False when the device refuses to store the save, so the app can say so. */
export const canStore = signal(true);

/** The last save that came from another tab, which has stored it already. */
let adopted: Save | null = null;

effect(() => {
  const next = save.value;
  if (next === adopted) return;
  if (guarded) {
    canStore.value = false;
    return;
  }
  const text = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, text);
    canStore.value = true;
  } catch {
    canStore.value = false;
  }
});

// The same workshop open in another tab would overwrite this one, so follow its changes.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  // Read what's there now, because the event may be older.
  const other = parseSave(localStorage.getItem(KEY) ?? '');
  if (other) save.value = adopted = other;
});

/** Swaps in a whole new save, when the player has asked for it. */
export const replaceSave = (next: Save): void => {
  guarded = false;
  save.value = next;
};

export const update = (change: Partial<Save>): void => {
  save.value = { ...save.value, ...change };
};

export const today = signal(dateKey(new Date()));
const checkDate = (): void => {
  today.value = dateKey(new Date());
};
/** Checks again just after midnight, for anyone who's still here. */
const waitForMidnight = (): void => {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  setTimeout(
    () => {
      checkDate();
      waitForMidnight();
    },
    midnight.getTime() - now.getTime() + 500,
  );
};
waitForMidnight();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkDate();
});

// ------------------------------------------------------------------------------------- Screens

const hash = signal(location.hash);
window.addEventListener('hashchange', () => {
  hash.value = location.hash;
});

/** The screen as path parts: "#/bench/moon" is ["bench", "moon"]. Empty on the home screen. */
export const route = computed(() => hash.value.replace(/^#\/?/, '').split('/').filter(Boolean));

export const go = (path: string): void => {
  location.hash = `#/${path}`;
};
