import { gearPath } from '../../core/gear';
import { spokesFor } from '../../gl/meshes';
import { positions, type Bench } from '../../game/bench';
import type { Selection } from './show';

interface Props {
  bench: Bench;
  selected: Selection | null;
  onSelect(s: Selection): void;
}

/** A flat drawing of the bench, for devices that can't draw it in 3D. */
export function PlanView({ bench, selected, onSelect }: Props) {
  const pos = positions(bench);
  const wheels = bench.arbors
    .flatMap((a) =>
      a.wheels.map((w) => ({ ...w, id: a.id, x: pos.get(a.id)![0], y: pos.get(a.id)![1] })),
    )
    .sort((a, b) => a.layer - b.layer);
  const r = Math.max(20, ...wheels.map((w) => Math.hypot(w.x, w.y) + w.teeth / 2 + 3));
  return (
    <svg
      class="plan"
      viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`}
      role="img"
      aria-label="Plan of the machine"
    >
      <g transform="scale(1 -1)">
        {wheels.map((w) => (
          <path
            key={`${w.id}/${w.layer}`}
            d={gearPath(w.teeth, 1, spokesFor(w.teeth))}
            transform={`translate(${w.x} ${w.y})`}
            class={selected?.arbor === w.id ? 'plan-wheel here' : 'plan-wheel'}
            fill-rule="evenodd"
            onClick={() => onSelect({ arbor: w.id, layer: w.layer })}
          />
        ))}
      </g>
    </svg>
  );
}
