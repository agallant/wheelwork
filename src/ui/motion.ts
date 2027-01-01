import { signal } from '@preact/signals';

const query = matchMedia('(prefers-reduced-motion: reduce)');

/** Whether the person has asked for less movement. Follows the setting while the app is open. */
export const reducedMotion = signal(query.matches);

query.addEventListener('change', () => {
  reducedMotion.value = query.matches;
});
