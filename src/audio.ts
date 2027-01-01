/** Every sound in the workshop, made on the spot with Web Audio. */
import { save } from './state';

let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

let waking = false;

/** Starts the sound, or starts it again. Browsers only allow that during a tap or a key press. */
function wake(): void {
  if (!save.value.settings.sound) return;
  try {
    context ??= new AudioContext();
  } catch {
    return;
  }
  // Besides "suspended", iOS has an "interrupted" state for phone calls.
  if (context.state === 'running') return;
  waking = true;
  void context
    .resume()
    .catch(() => undefined)
    .finally(() => (waking = false));
}
document.addEventListener('click', wake, true);
document.addEventListener('keydown', wake, true);

/** Where to play something, or null when it has to be silent. */
function output(): AudioContext | null {
  if (!context || !save.value.settings.sound || document.visibilityState === 'hidden') return null;
  return context.state === 'running' || waking ? context : null;
}

document.addEventListener('visibilitychange', () => {
  // The next tap starts it again.
  if (document.visibilityState === 'hidden') void context?.suspend().catch(() => undefined);
});

interface Tone {
  freq: number;
  /** Seconds to fade away. */
  decay: number;
  gain: number;
  at?: number;
  type?: OscillatorType;
}

function tone(ctx: AudioContext, { freq, decay, gain, at = 0, type = 'sine' }: Tone): void {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + decay + 0.02);
}

function click(ctx: AudioContext, freq: number, gain: number, at = 0, length = 0.03): void {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 4;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(t);
  s.stop(t + length + 0.01);
}

/** A struck bell: partials that aren't quite in tune, as in a real one. */
function bell(ctx: AudioContext, freq: number, gain: number, at = 0): void {
  const partials = [
    [0.5, 0.5, 2.4],
    [1, 1, 2],
    [1.19, 0.5, 1.6],
    [1.56, 0.3, 1.1],
    [2, 0.45, 1.2],
    [2.74, 0.25, 0.7],
    [4.1, 0.12, 0.35],
  ] as const;
  for (const [ratio, level, decay] of partials) {
    tone(ctx, { freq: freq * ratio, decay, gain: gain * level, at });
  }
}

const buzz = (pattern: number | number[]): void => {
  if (save.value.settings.haptics) navigator.vibrate?.(pattern);
};

export const sound = {
  tick(): void {
    const ctx = output();
    if (ctx) click(ctx, 3400, 0.16);
  },
  /** A wheel dropped on its arbor. Bigger wheels sound lower. */
  place(teeth: number): void {
    buzz(8);
    const ctx = output();
    if (!ctx) return;
    click(ctx, 2200, 0.4);
    tone(ctx, { freq: 2600 - Math.min(1900, teeth * 14), decay: 0.28, gain: 0.05 });
    tone(ctx, { freq: 4100 - Math.min(2600, teeth * 20), decay: 0.16, gain: 0.025 });
  },
  remove(): void {
    const ctx = output();
    if (ctx) click(ctx, 900, 0.5, 0, 0.06);
  },
  jam(): void {
    buzz([20, 40, 20]);
    const ctx = output();
    if (!ctx) return;
    click(ctx, 500, 0.7, 0, 0.12);
    tone(ctx, { freq: 130, decay: 0.3, gain: 0.12, type: 'sawtooth' });
  },
  star(n: number): void {
    buzz(15);
    const ctx = output();
    if (ctx) bell(ctx, [523.25, 659.25, 783.99][n] ?? 523.25, 0.16);
  },
  coins(): void {
    const ctx = output();
    if (!ctx) return;
    for (let i = 0; i < 5; i++) {
      tone(ctx, { freq: 3100 + ((i * 7) % 5) * 260, decay: 0.16, gain: 0.04, at: i * 0.06 });
    }
  },
  fail(): void {
    buzz(60);
    const ctx = output();
    if (ctx) bell(ctx, 196, 0.2);
  },
};
