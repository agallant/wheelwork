import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSave } from './game/progress';

const rich = (guineas: number): string => JSON.stringify({ ...newSave(), guineas });

/** Just enough of a browser for the save to live in. */
function browser(stored: Record<string, string>, refuse: (key: string) => boolean = () => false) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const writes: string[] = [];
  const on = (type: string, f: (e: unknown) => void): void => {
    listeners[type] = f;
  };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => stored[k] ?? null,
    setItem: (k: string, v: string) => {
      if (refuse(k)) throw new Error('full');
      writes.push(k);
      stored[k] = v;
    },
  });
  vi.stubGlobal('window', { addEventListener: on });
  vi.stubGlobal('document', { addEventListener: on, visibilityState: 'visible' });
  vi.stubGlobal('location', { hash: '' });
  return { stored, writes, listeners };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date(2027, 0, 1, 23, 50) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the save on the device', () => {
  it('sets an unreadable save aside before starting again', async () => {
    const { stored } = browser({ wheelwork: 'mangled' });
    const { save } = await import('./state');
    expect(save.value.guineas).toBe(0);
    expect(stored['wheelwork-unreadable']).toBe('mangled');
  });

  it('leaves an unreadable save alone when there is no room to set it aside', async () => {
    const { stored } = browser({ wheelwork: 'mangled' }, (k) => k.endsWith('unreadable'));
    const { canStore, replaceSave, update } = await import('./state');
    update({ guineas: 5 });
    expect(stored.wheelwork).toBe('mangled');
    expect(canStore.value).toBe(false);
    replaceSave({ ...newSave(), guineas: 7 });
    expect(JSON.parse(stored.wheelwork!).guineas).toBe(7);
    expect(canStore.value).toBe(true);
  });

  it('follows another tab without writing back what it read', async () => {
    const { stored, writes, listeners } = browser({ wheelwork: rich(1) });
    const { save, update } = await import('./state');
    writes.length = 0;
    // The event is about an older write than the one that's there now.
    stored.wheelwork = rich(3);
    listeners.storage!({ key: 'wheelwork', newValue: rich(2) });
    expect(save.value.guineas).toBe(3);
    expect(writes).toEqual([]);
    update({ guineas: 4 });
    expect(JSON.parse(stored.wheelwork).guineas).toBe(4);
  });
});

it('moves on to the next day at midnight, every night', async () => {
  browser({});
  const { today } = await import('./state');
  expect(today.value).toBe('2027-01-01');
  vi.advanceTimersByTime(11 * 60_000);
  expect(today.value).toBe('2027-01-02');
  vi.advanceTimersByTime(24 * 3600_000);
  expect(today.value).toBe('2027-01-03');
});
