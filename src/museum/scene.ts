/** Builds the 3D view of an exhibit. */
import type { Machine } from '../core/mechanism';
import type { Vec3 } from '../gl/math';
import type { Part, Renderer } from '../gl/renderer';
import { SELECTED, STEEL } from '../scene/finish';
import { layerZ, MachineScene, type ShaftLook } from '../scene/machine-scene';
import { OrreryScene } from '../orrery/scene';
import { J2000, PERIOD } from '../sky/ephemeris';
import { antikythera, arborIndex, PIN_AT } from './antikythera';
import { ferguson, huygens, watt } from './exhibits';

export interface ExhibitView {
  parts: readonly Part[];
  focus: { at: Vec3; radius: number };
  pose(turns: number): void;
}

/** Marks the wheel that isn't the original one yet. */
function mark(scene: MachineScene, arbor: number, lost: boolean): void {
  if (lost) for (const p of scene.byArbor[arbor]!) p.glow = SELECTED;
}

const spanOf = (m: Machine, arbor: number): [number, number] => {
  const layers = m.wheels.filter((w) => w.arbor === arbor).map((w) => w.layer);
  return [layerZ(Math.min(...layers)), layerZ(Math.max(...layers)) + 2.3];
};

export function exhibitView(
  renderer: Renderer,
  id: string,
  teeth: number,
  finish: string,
  lost: boolean,
): ExhibitView {
  if (id === 'huygens') {
    const o = new OrreryScene(renderer, huygens(teeth), finish, J2000, -1);
    const saturn = o.orrery.fittings.find((f) => f.body === 'saturn');
    if (saturn) mark(o.scene, saturn.arbor, lost);
    o.showLamps(false);
    return {
      parts: o.parts,
      focus: o.focus,
      pose: (turns) => o.pose(J2000 + turns * PERIOD.siderealYear),
    };
  }

  const machine =
    id === 'watt' ? watt(teeth) : id === 'ferguson' ? ferguson(teeth) : antikythera(teeth).machine;
  const top = layerZ(Math.max(...machine.wheels.map((w) => w.layer))) + 2;

  const shafts: Record<string, (i: number) => ShaftLook | null> = {
    watt: (i) => (i === 0 ? null : { low: 0.4, high: top + 1.5, radius: i === 2 ? 2.4 : 1.8 }),
    ferguson: (i) => {
      if (i === 0) return null;
      if (i < 3) return { low: 0, high: top + 1, radius: 1.6 };
      // Three tubes, one inside the other. The lowest wheel has the innermost, so the top hand.
      const k = i - 3;
      return { low: layerZ(1 + k), high: top + 7 - k * 2.4, radius: 1 + k * 0.45, hand: 15 - k };
    },
    antikythera: (i) => {
      const hands: Record<string, [number, number, number]> = {
        b: [4, 2.4, 62],
        moon: [7, 1.5, 46],
        n: [2.5, 1.5, 22],
        o: [2.5, 1.5, 22],
        g: [2.5, 1.5, 22],
      };
      const name = machine.arbors[i]!.name!;
      const [low, high] = spanOf(machine, i);
      const hand = hands[name];
      if (hand)
        return {
          low,
          high: top + hand[0],
          radius: hand[1],
          hand: hand[2],
          handMaterial: name === 'moon' ? STEEL : undefined,
        };
      if (name === 'eOut') return { low, high, radius: 1.2 };
      return { low: name === 'table' ? 0 : low - 0.5, high, radius: 1.8 };
    },
  };
  const scene = new MachineScene(renderer, machine, {
    finish,
    arm: id === 'watt' || id === 'ferguson',
    shaftFor: shafts[id],
    slotAt: () => ({ z: layerZ(2) + 1.8, radius: PIN_AT }),
  });
  const lostArbor = { watt: 1, ferguson: 3, antikythera: arborIndex('d') }[id]!;
  mark(scene, lostArbor, lost);
  return { parts: scene.parts, focus: scene.focus, pose: (turns) => scene.pose(turns) };
}
