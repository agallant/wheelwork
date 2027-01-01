/** Turns a mechanism into parts to draw, and keeps them posed as it runs. */
import { tipRadius } from '../core/gear';
import { PIN_RADIUS } from '../game/bench';
import { makePoser, solve, type Machine, type Poser } from '../core/mechanism';
import { hitPlane, type Ray } from '../gl/camera';
import { mat4, place, type Vec3 } from '../gl/math';
import {
  barMesh,
  gearMesh,
  handMesh,
  ringGearMesh,
  rodMesh,
  sphereMesh,
  WHEEL_THICKNESS,
} from '../gl/meshes';
import type { Part, Renderer } from '../gl/renderer';
import { BLUED, DARK, GILT, ground, RUBY, STEEL, wheelMaterial } from './finish';

/** Height between layers, in modules. */
export const PITCH = 3;
export const BASE = 1.6;
export const layerZ = (layer: number): number => BASE + layer * PITCH;

export interface ShaftLook {
  low: number;
  high: number;
  radius: number;
  /** Length of a hand on top. */
  hand?: number;
  handMaterial?: Part['material'];
}

export interface SceneOptions {
  finish: string;
  /** Arbors held from above by a jewelled cock, because something blocks the way down. */
  hung?: (arbor: number) => boolean;
  /** Arbors that carry a hand. */
  hands?: readonly number[];
  shaft?: number;
  /** Where to draw a pin and slot, when it isn't on top of everything. */
  slotAt?: (to: number) => { z: number; radius: number };
  /** Overrides how an arbor's shaft is drawn. Null leaves it out. */
  shaftFor?: (arbor: number) => ShaftLook | null;
  /** Draw the arm that arbor 0 is, for machines whose train rides on it. */
  arm?: boolean;
}

type Mover = (ang: Float64Array, pos: Float64Array) => void;

export class MachineScene {
  readonly parts: Part[] = [];
  /** Parts that belong to each arbor, for highlighting. */
  readonly byArbor: Part[][];
  readonly focus: { at: Vec3; radius: number };
  /** World positions of the arbors, as x, y pairs, at the last pose. */
  readonly positions: Float64Array;
  readonly angles: Float64Array;
  private readonly movers: Mover[] = [];
  private readonly poser: Poser | null;
  /** Height of the top of the highest wheel. */
  readonly top: number;

  constructor(
    renderer: Renderer,
    readonly machine: Machine,
    options: SceneOptions,
  ) {
    const { arbors, wheels } = machine;
    const shaft = options.shaft ?? 1.4;
    renderer.define('rod', rodMesh);
    renderer.define('bar', barMesh);
    renderer.define('hand', handMesh);
    renderer.define('ground', groundMesh);
    renderer.define('sphere', sphereMesh);

    const solution = solve(machine);
    this.poser = solution.ok ? makePoser(machine, solution.rates) : null;
    this.positions = new Float64Array(arbors.length * 2);
    this.angles = new Float64Array(arbors.length);
    this.byArbor = arbors.map(() => []);
    this.pose(0);
    this.focus = this.measure();
    this.top = layerZ(Math.max(0, ...wheels.map((w) => w.layer))) + WHEEL_THICKNESS;

    const g: Part = {
      mesh: 'ground',
      material: ground(this.focus.at[0], this.focus.at[1], this.focus.radius * 2.6),
      model: place(
        mat4(),
        this.focus.at[0],
        this.focus.at[1],
        0,
        0,
        this.focus.radius * 30,
        this.focus.radius * 30,
        1,
      ),
      flat: true,
    };
    this.parts.push(g);

    wheels.forEach((w, i) => {
      const scale = w.module ?? 1;
      const mesh = w.ring
        ? renderer.define(`ring-${w.teeth}`, () => ringGearMesh(w.teeth))
        : renderer.define(`gear-${w.teeth}`, () => gearMesh(w.teeth));
      const part: Part = {
        mesh,
        material: wheelMaterial(options.finish, w.arbor),
        model: mat4(),
      };
      const z = layerZ(w.layer);
      const phase = this.poser?.phases[i] ?? 0;
      this.add(w.arbor, part, (ang, pos) =>
        place(
          part.model,
          pos[w.arbor * 2]!,
          pos[w.arbor * 2 + 1]!,
          z,
          ang[w.arbor]! + phase,
          scale,
          scale,
          1,
        ),
      );
    });

    arbors.forEach((_, i) => {
      if (options.arm && i === machine.input) return;
      if (options.shaftFor) {
        const s = options.shaftFor(i);
        if (!s) return;
        this.rod(i, s.low, s.high, s.radius, STEEL);
        if (s.hand) this.hand(i, s.high - 0.6, s.hand, s.handMaterial);
        return;
      }
      const layers = wheels.filter((w) => w.arbor === i).map((w) => w.layer);
      const hung = options.hung?.(i) ?? false;
      const hasHand = options.hands?.includes(i) ?? false;
      // A hung shaft stops under its own lowest wheel, clear of whatever is in the way below.
      const low = hung && layers.length ? layerZ(Math.min(...layers)) - 0.4 : 0;
      const slotFrom = machine.slots?.find((s) => s.to === i);
      let high = layerZ(Math.max(0, ...layers)) + WHEEL_THICKNESS + 1.1;
      if (hung || hasHand) high = Math.max(high, this.top + 1.4);
      this.rod(i, slotFrom ? this.top : low, high, shaft, STEEL);
      if (hung) {
        this.rod(i, high, high + 0.9, shaft * 1.9, GILT);
        this.rod(i, high + 0.9, high + 1.4, shaft * 0.95, RUBY);
      } else if (!slotFrom) {
        this.rod(i, 0, 0.9, shaft * 2, GILT);
      }
      if (hasHand) this.hand(i, high + 0.2, this.focus.radius * 0.3 + 6);
    });

    machine.slots?.forEach((s) => this.pinAndSlot(s.from, s.to, s.offset, options.slotAt?.(s.to)));
    if (options.arm) this.arm();
    this.pose(0);
  }

  /** Adds a part that belongs to an arbor, with a function that places it at each pose. */
  add(arbor: number, part: Part, move: Mover): void {
    this.parts.push(part);
    this.byArbor[arbor]!.push(part);
    this.movers.push(move);
  }

  rod(i: number, from: number, to: number, radius: number, material: Part['material']) {
    const part: Part = { mesh: 'rod', material, model: mat4() };
    this.add(i, part, (ang, pos) =>
      place(part.model, pos[i * 2]!, pos[i * 2 + 1]!, from, ang[i]!, radius, radius, to - from),
    );
  }

  private hand(i: number, z: number, length: number, material = BLUED): void {
    const part: Part = { mesh: 'hand', material, model: mat4() };
    this.add(i, part, (ang, pos) =>
      place(part.model, pos[i * 2]!, pos[i * 2 + 1]!, z, ang[i]!, length, length, length),
    );
  }

  /** A disc with a pin on the driving arbor, and a slotted bar on the hand's own arbor. */
  private pinAndSlot(
    from: number,
    to: number,
    offset: number,
    { z, radius } = { z: this.top + 0.3, radius: PIN_RADIUS },
  ): void {
    const pin: Part = { mesh: 'rod', material: GILT, model: mat4() };
    this.add(from, pin, (ang, pos) =>
      place(
        pin.model,
        pos[from * 2]! + radius * Math.cos(ang[from]!),
        pos[from * 2 + 1]! + radius * Math.sin(ang[from]!),
        z,
        0,
        0.8,
        0.8,
        2.6,
      ),
    );
    this.rod(from, z, z + 0.8, radius + 1.6, DARK);
    for (const side of [-1, 1]) {
      const rail: Part = { mesh: 'bar', material: BLUED, model: mat4() };
      const length = radius * (1 + offset) + 2;
      this.add(to, rail, (ang, pos) => {
        const a = ang[to]!;
        place(
          rail.model,
          pos[to * 2]! - side * 1.3 * Math.sin(a),
          pos[to * 2 + 1]! + side * 1.3 * Math.cos(a),
          z + 1,
          a,
          length,
          0.9,
          0.9,
        );
      });
    }
  }

  /** The arm that carries a riding train, drawn as a bar under each arbor it holds. */
  private arm(): void {
    this.machine.arbors.forEach((a) => {
      if (a.carrier !== 0) return;
      const length = Math.hypot(a.x, a.y);
      const own = Math.atan2(a.y, a.x);
      const bar: Part = { mesh: 'bar', material: STEEL, model: mat4() };
      this.add(0, bar, (ang) => place(bar.model, 0, 0, 0.35, ang[0]! + own, length, 3, 0.8));
    });
  }

  /** A disc that holds the whole machine, whichever way any arm is pointing. */
  private measure(): { at: Vec3; radius: number } {
    const { arbors, wheels } = this.machine;
    const reach = arbors.map((_, i) =>
      Math.max(
        4,
        ...wheels.filter((w) => w.arbor === i).map((w) => tipRadius(w.teeth) * (w.module ?? 1)),
      ),
    );
    const rides = arbors.some((a) => a.carrier !== undefined);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    reach.forEach((r, i) => {
      const x = this.positions[i * 2]!;
      const y = this.positions[i * 2 + 1]!;
      [x0, x1] = [Math.min(x0, x - r), Math.max(x1, x + r)];
      [y0, y1] = [Math.min(y0, y - r), Math.max(y1, y + r)];
    });
    const at: Vec3 = rides ? [0, 0, 4] : [(x0 + x1) / 2, (y0 + y1) / 2, 4];
    const radius = Math.max(
      24,
      ...reach.map(
        (r, i) =>
          r + Math.hypot(this.positions[i * 2]! - at[0], this.positions[i * 2 + 1]! - at[1]),
      ),
    );
    return { at, radius: radius + 4 };
  }

  /** Moves everything to where it is after the input has made `turns` turns. */
  pose(turns: number): void {
    if (!this.poser) return;
    this.poser.angles(turns, this.angles);
    this.poser.positions(this.angles, this.positions);
    for (const move of this.movers) move(this.angles, this.positions);
  }

  /** The topmost wheel under a ray, as an index into the machine's wheels. */
  pick(ray: Ray, slack = 1): number | null {
    let best: number | null = null;
    let layer = -1;
    this.machine.wheels.forEach((w, i) => {
      const hit = hitPlane(ray, layerZ(w.layer) + WHEEL_THICKNESS);
      if (!hit || w.layer <= layer) return;
      const d = Math.hypot(
        hit[0] - this.positions[w.arbor * 2]!,
        hit[1] - this.positions[w.arbor * 2 + 1]!,
      );
      if (d <= tipRadius(w.teeth) * (w.module ?? 1) + slack) [best, layer] = [i, w.layer];
    });
    return best;
  }

  /** The arbor whose centre is nearest a ray, within `reach`. */
  pickArbor(ray: Ray, reach: number): number | null {
    const hit = hitPlane(ray, this.top);
    if (!hit) return null;
    let best: number | null = null;
    let nearest = reach;
    this.machine.arbors.forEach((_, i) => {
      const d = Math.hypot(hit[0] - this.positions[i * 2]!, hit[1] - this.positions[i * 2 + 1]!);
      if (d < nearest) [best, nearest] = [i, d];
    });
    return best;
  }
}

/** A square of side 2 in the plane z = 0. */
function groundMesh() {
  return {
    // prettier-ignore
    vertices: new Float32Array([
      -1, -1, 0, 0, 0, 1,
       1, -1, 0, 0, 0, 1,
       1,  1, 0, 0, 0, 1,
      -1,  1, 0, 0, 0, 1,
    ]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  };
}
