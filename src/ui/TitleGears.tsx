import { useEffect, useRef } from 'preact/hooks';
import { gearPath, meshPhase } from '../core/gear';
import { reducedMotion } from './motion';

interface Wheel {
  x: number;
  y: number;
  teeth: number;
  /** Rotation at the start, in radians. */
  phase: number;
  /** Radians per second. */
  speed: number;
  d: string;
}

const MODULE = 2;

/** A small train of real, correctly meshing wheels: each one is driven by the one before it. */
function buildTrain(): Wheel[] {
  const spec = [
    { teeth: 64, bearing: 0, spokes: 6 },
    { teeth: 18, bearing: -0.75, spokes: 0 },
    { teeth: 45, bearing: 0.35, spokes: 5 },
    { teeth: 12, bearing: 1.4, spokes: 0 },
    { teeth: 30, bearing: 2.6, spokes: 4 },
  ];
  const wheels: Wheel[] = [];
  for (const { teeth, bearing, spokes } of spec) {
    const prev = wheels.at(-1);
    const d = gearPath(teeth, MODULE, spokes);
    if (!prev) {
      wheels.push({ x: 0, y: 0, teeth, phase: 0, speed: 0.1, d });
      continue;
    }
    const dist = ((prev.teeth + teeth) / 2) * MODULE;
    wheels.push({
      x: prev.x + dist * Math.cos(bearing),
      y: prev.y + dist * Math.sin(bearing),
      teeth,
      phase: meshPhase(prev.teeth, prev.phase, teeth, bearing),
      speed: (-prev.speed * prev.teeth) / teeth,
      d,
    });
  }
  return wheels;
}

const TRAIN = buildTrain();
const PAD = 2 * MODULE;
const extent = (sign: number, axis: 'x' | 'y'): number =>
  sign * Math.max(...TRAIN.map((w) => sign * w[axis] + (w.teeth / 2) * MODULE + PAD));
const [X0, X1, Y0, Y1] = [extent(-1, 'x'), extent(1, 'x'), extent(-1, 'y'), extent(1, 'y')];

const turn = (w: Wheel, t: number): string =>
  `translate(${w.x} ${w.y}) rotate(${((w.phase + w.speed * t) * 180) / Math.PI})`;

export function TitleGears() {
  const refs = useRef<(SVGPathElement | null)[]>([]);

  const still = reducedMotion.value;

  useEffect(() => {
    if (still) return;
    let frame = 0;
    const tick = (ms: number): void => {
      TRAIN.forEach((w, i) => refs.current[i]?.setAttribute('transform', turn(w, ms / 1000)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [still]);

  return (
    <svg class="title-gears" viewBox={`${X0} ${Y0} ${X1 - X0} ${Y1 - Y0}`} aria-hidden="true">
      <defs>
        <radialGradient id="brass">
          <stop offset="0" stop-color="#f6d796" />
          <stop offset="0.7" stop-color="#d3a04a" />
          <stop offset="1" stop-color="#a87628" />
        </radialGradient>
      </defs>
      {TRAIN.map((w, i) => (
        <path
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          d={w.d}
          transform={turn(w, 0)}
          fill="url(#brass)"
          fill-rule="evenodd"
          stroke="#5d3f14"
          stroke-width="0.5"
        />
      ))}
    </svg>
  );
}
