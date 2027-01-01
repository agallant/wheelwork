import { inspect, ROOT, settle, toMachine, arborOf, positions, type Bench } from '../../game/bench';
import { solve } from '../../core/mechanism';
import { toNumber } from '../../core/rational';
import { hitPlane, type Ray } from '../../gl/camera';
import type { Part } from '../../gl/renderer';
import { CLASHING, SELECTED } from '../../scene/finish';
import { BASE, MachineScene } from '../../scene/machine-scene';
import { reducedMotion } from '../motion';
import type { Show, StageHandle } from '../Stage';

export interface Selection {
  arbor: number;
  layer: number | null;
}

interface Hooks {
  select(s: Selection | null): void;
  /** An arbor was swung to a new place. */
  moved(b: Bench): void;
}

/** The fastest any wheel turns while the player is building, in turns a second. */
const CALM = 0.22;

/** Shows a bench on the stage, turns it over gently, and lets arbors be dragged about. */
export class BenchShow implements Show {
  parts: Part[] = [];
  focus: Show['focus'] = { at: [0, 0, 4], radius: 30 };
  /** Multiplies the speed, for the Test of Time. */
  rush = 1;
  paused = false;
  private scene: MachineScene | null = null;
  private bench: Bench | null = null;
  private selection: Selection | null = null;
  private ids: number[] = [];
  private turns = 0;
  private rate = CALM;
  private dragged: Bench | null = null;

  constructor(
    private readonly stage: StageHandle,
    private readonly arm: boolean,
    private readonly finish: string,
    private readonly hooks: Hooks,
  ) {}

  set(bench: Bench, selection: Selection | null): void {
    const rebuilt = bench !== this.bench;
    this.bench = bench;
    this.selection = selection;
    if (rebuilt) this.build(bench);
    this.paint();
    this.stage.invalidate();
  }

  private build(bench: Bench): void {
    const { machine, index, hands } = toMachine(bench, this.arm);
    const { support } = inspect(bench);
    const idAt: number[] = [];
    for (const [id, i] of index) idAt[i] = id;
    this.ids = idAt;
    this.scene = new MachineScene(this.stage.renderer, machine, {
      finish: this.finish,
      arm: this.arm,
      hands: [...hands.values()],
      hung: (i) => support.get(idAt[i] ?? -1) === 'above',
    });
    const solved = solve(machine);
    const fastest = solved.ok
      ? Math.max(1, ...solved.rates.map((r) => Math.abs(toNumber(r[0]!))))
      : 1;
    this.rate = CALM / fastest;
    this.scene.pose(this.turns);
    this.parts = this.scene.parts;
    this.focus = this.scene.focus;
  }

  private paint(): void {
    const scene = this.scene;
    if (!scene || !this.bench) return;
    const bad = new Set(inspect(this.dragged ?? this.bench).clashes.flat());
    scene.byArbor.forEach((parts, i) => {
      const id = this.ids[i] ?? -1;
      const glow = bad.has(id) ? CLASHING : id === this.selection?.arbor ? SELECTED : undefined;
      for (const p of parts) p.glow = glow;
    });
  }

  frame(dt: number): boolean {
    if (this.paused || !this.scene || this.dragged || reducedMotion.peek()) return false;
    this.turns += dt * this.rate * this.rush;
    this.scene.pose(this.turns);
    return true;
  }

  private find(ray: Ray): Selection | null {
    const scene = this.scene;
    if (!scene) return null;
    const wheel = scene.pick(ray);
    if (wheel !== null) {
      const w = scene.machine.wheels[wheel]!;
      return { arbor: this.ids[w.arbor]!, layer: w.layer };
    }
    const near = scene.pickArbor(ray, 6);
    const id = near === null ? undefined : this.ids[near];
    return id === undefined ? null : { arbor: id, layer: null };
  }

  tap(ray: Ray): void {
    this.hooks.select(this.find(ray));
  }

  /** Only the arbor that's already selected can be dragged, so a swipe still turns the view. */
  grab(ray: Ray): boolean {
    const hit = this.find(ray);
    return !!hit && hit.arbor === this.selection?.arbor && hit.arbor !== ROOT && !this.paused;
  }

  drag(ray: Ray): void {
    const bench = this.bench;
    const id = this.selection?.arbor;
    if (!bench || id === undefined) return;
    const arbor = arborOf(bench, id);
    const hit = hitPlane(ray, BASE);
    if (!arbor?.from || !hit) return;
    // Undo the turn of the arm, so the pointer is in the same frame as the layout.
    const arm = this.arm ? -(this.scene?.angles[0] ?? 0) : 0;
    const x = hit[0] * Math.cos(arm) - hit[1] * Math.sin(arm);
    const y = hit[0] * Math.sin(arm) + hit[1] * Math.cos(arm);
    const [px, py] = positions(bench).get(arbor.from.arbor)!;
    const bearing = Math.atan2(y - py, x - px);
    this.dragged = {
      ...bench,
      arbors: bench.arbors.map((a) => (a.id === id ? { ...a, bearing } : a)),
    };
    this.build(this.dragged);
    this.paint();
    this.stage.invalidate();
  }

  release(): void {
    const b = this.dragged;
    this.dragged = null;
    if (b && this.selection) this.hooks.moved(settle(b, this.selection.arbor));
  }
}
