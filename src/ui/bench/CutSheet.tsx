import { useState } from 'preact/hooks';
import { toStl, toSvg, type Blueprint, type Cutting } from '../../core/fabricate';
import { tipRadius } from '../../core/gear';
import { arborRoom, inspect, positions, ROOT, type Bench } from '../../game/bench';
import { download } from '../download';
import { Sheet } from '../Sheet';

interface Props {
  bench: Bench;
  name: string;
  /** Whether it has a turning arm, which the files leave out. */
  arm: boolean;
  onClose(): void;
}

const SIZES = [0.8, 1, 1.5, 2, 3];
const BORES = [2, 3, 4, 5, 6, 8];
const KERFS = [0, 0.1, 0.15, 0.2, 0.3];

/** Saves the machine as files for a laser cutter or a 3D printer. */
export function CutSheet({ bench, name, arm, onClose }: Props) {
  const [c, setC] = useState<Cutting>({ module: 1.5, bore: 3, kerf: 0.15, thickness: 4 });
  const at = positions(bench);
  const { clashes, support } = inspect(bench);
  const plan: Blueprint = {
    wheels: bench.arbors.flatMap((a) => a.wheels.map((w) => w.teeth)),
    arbors: bench.arbors.map((a, i) => {
      const [x, y] = at.get(a.id)!;
      return {
        x,
        // Down the page is down the bench.
        y: -y,
        reach: Math.max(0, ...a.wheels.map((w) => tipRadius(w.teeth))),
        label: a.id === ROOT ? 'Drive' : `Arbor ${i}`,
        hung: support.get(a.id) === 'above',
      };
    }),
  };
  const biggest = Math.max(...plan.wheels);
  // Leave a millimetre round every arbor.
  const problem = clashes.length
    ? 'Some of these wheels hit each other. Untangle the machine first.'
    : arborRoom(bench) * c.module < c.bore + 2
      ? 'An arbor that thick doesn’t fit between these wheels. Use a thinner one, or bigger teeth.'
      : '';
  const bridged = plan.arbors.some((a) => a.hung);
  const slotted = Object.values(bench.hands).some((h) => h?.slot);
  const extras = [arm && 'turning arm', slotted && 'pin and slot']
    .filter(Boolean)
    .join(' and the ');
  const file = `wheelwork-${name}`;

  const choice = (key: keyof Cutting, label: string, options: readonly number[]) => (
    <label class="choice">
      {label}
      <select value={c[key]} onChange={(e) => setC({ ...c, [key]: Number(e.currentTarget.value) })}>
        {options.map((x) => (
          <option key={x} value={x}>
            {x} mm
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Sheet title="Make it for real" onClose={onClose}>
      <p>
        These are true involute gears, so they’ll mesh in plywood, acrylic or plastic. You need{' '}
        {plan.wheels.length} wheels and {plan.arbors.length} arbors.
      </p>
      {choice('module', 'Tooth size (module)', SIZES)}
      {choice('bore', 'Arbor thickness', BORES)}
      {choice('kerf', 'Width of the laser’s cut', KERFS)}
      {choice('thickness', 'Wheel thickness for printing', [2, 3, 4, 5, 6, 8])}
      <p class="hint">
        The biggest wheel will be {Math.round(2 * tipRadius(biggest) * c.module)} mm across.
      </p>
      <p class="coach problem" role="status">
        {problem}
      </p>
      <div class="row">
        <button
          class="btn primary"
          disabled={!!problem}
          onClick={() => download(`${file}.svg`, 'image/svg+xml', toSvg(plan, c))}
        >
          Save SVG to cut
        </button>
        <button
          class="btn"
          disabled={!!problem}
          onClick={() => download(`${file}.stl`, 'model/stl', toStl(plan, c))}
        >
          Save STL to print
        </button>
      </div>
      <p class="hint">
        In the SVG, red lines are cuts and blue ones are labels. It includes{' '}
        {bridged
          ? 'two plates, because some arbors have to hang from above. Join them with four posts through the corner holes.'
          : 'a plate with the arbor holes at exactly the right distances.'}
        {extras && ` You’ll have to make the ${extras} yourself.`}
      </p>
    </Sheet>
  );
}
