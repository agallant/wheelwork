/** App-wide state: the save, which is written to the device on every change, and the screen. */
import { computed, effect, signal } from '@preact/signals';
import { dateKey } from './game/daily';
import { newSave, parseSave, type Save } from './game/progress';

const KEY = 'wheelwork';

function load(): Save {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return newSave();
    const save = parseSave(text);
    if (save) return save;
    // Something is there but can't be read. Keep a copy before starting again.
    localStorage.setItem(`${KEY}-unreadable`, text);
  } catch {
    // Storage is blocked, so this visit won't be remembered.
  }
  return newSave();
}

export const save = signal<Save>(load());
/** False when the device refuses to store the save, so the app can say so. */
export const canStore = signal(true);

effect(() => {
  const text = JSON.stringify(save.value);
  try {
    localStorage.setItem(KEY, text);
    canStore.value = true;
  } catch {
    canStore.value = false;
  }
});

// The same workshop open in another tab would overwrite this one, so follow its changes.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  const other = parseSave(e.newValue);
  if (other) save.value = other;
});

export const update = (change: Partial<Save>): void => {
  save.value = { ...save.value, ...change };
};

export const today = signal(dateKey(new Date()));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') today.value = dateKey(new Date());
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
