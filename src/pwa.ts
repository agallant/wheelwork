import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';

/** Set when a newer build is installed and waiting; calling it reloads into that build. */
export const applyUpdate = signal<(() => void) | null>(null);

const HOUR = 60 * 60 * 1000;

export function registerServiceWorker(): void {
  const update = registerSW({
    onNeedRefresh() {
      applyUpdate.value = () => void update(true);
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // An installed app can stay open for days, so look for updates now and then, and when it
      // comes back to the foreground. Offline, the check fails quietly until next time.
      const check = (): void => void registration.update().catch(() => undefined);
      setInterval(check, HOUR);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}
