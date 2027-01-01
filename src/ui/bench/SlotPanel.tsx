import type { SlotSetting } from '../../game/bench';
import { unevenError, type Goal } from '../../game/score';

interface Props {
  goal: Goal;
  slot: SlotSetting;
  onChange(slot: SlotSetting): void;
}

const W = 300;
const H = 84;

/** The pin and slot's two settings, with the error over one orbit drawn live. */
export function SlotPanel({ goal, slot, onChange }: Props) {
  const errors = unevenError(goal, slot).map((e) => e * goal.perTurn);
  const worst = Math.max(...errors.map(Math.abs));
  const scale = Math.max(worst, goal.tolerance) * 1.15;
  const x = (i: number): number => (i / (errors.length - 1)) * W;
  const y = (e: number): number => H / 2 - (e / scale) * (H / 2);
  const line = errors
    .map((e, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(e).toFixed(1)}`)
    .join('');
  const ok = worst <= goal.tolerance;
  return (
    <div class="slot-panel">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <rect
          x="0"
          width={W}
          y={y(goal.tolerance)}
          height={y(-goal.tolerance) - y(goal.tolerance)}
          class="slot-band"
        />
        <path d={`M0 ${H / 2}H${W}`} class="slot-zero" />
        <path d={line} class={ok ? 'slot-line ok' : 'slot-line'} />
      </svg>
      <p aria-live="polite">
        Strays up to <strong>{worst.toFixed(2)}°</strong> in one orbit ({goal.tolerance}° allowed)
      </p>
      <label>
        <span>Offset</span>
        <input
          type="range"
          min="0"
          max="0.5"
          step="0.002"
          value={slot.offset}
          onInput={(e) => onChange({ ...slot, offset: Number(e.currentTarget.value) })}
        />
        <output>{slot.offset.toFixed(3)}</output>
      </label>
      <label>
        <span>Fastest at</span>
        <input
          type="range"
          min="0"
          max="359"
          step="1"
          value={slot.direction}
          onInput={(e) => onChange({ ...slot, direction: Number(e.currentTarget.value) })}
        />
        <output>{slot.direction}°</output>
      </label>
    </div>
  );
}
