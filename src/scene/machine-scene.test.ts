import { expect, it } from 'vitest';
import { addMesh, addWheel, emptyBench, positions, ROOT, setHand, toMachine } from '../game/bench';
import type { Renderer } from '../gl/renderer';
import { layerZ, MachineScene } from './machine-scene';

it('puts every wheel on its own arbor at its own height, and picks the one under a finger', () => {
  let b = addMesh(emptyBench(12), ROOT, 0, 48);
  b = addWheel(b, 1, 15);
  b = setHand(addMesh(b, 1, 1, 45), 'x', 2, { offset: 0.2, direction: 30 });
  const { machine, hands } = toMachine(b);
  // Nothing is drawn here, so the scene only needs somewhere to name its meshes.
  const renderer = { define: (key: string) => key } as unknown as Renderer;
  const s = new MachineScene(renderer, machine, { finish: 'brass', hands: [...hands.values()] });
  const wheels = s.parts.filter((p) => p.mesh.startsWith('gear-'));
  expect(wheels.map((p) => p.mesh)).toEqual(['gear-12', 'gear-48', 'gear-15', 'gear-45']);
  s.pose(0.37);
  const at = positions(b);
  wheels.forEach((p, i) => {
    const w = machine.wheels[i]!;
    const [x, y] = at.get([0, 1, 1, 2][i]!)!;
    expect(p.model[12]).toBeCloseTo(x, 4);
    expect(p.model[13]).toBeCloseTo(y, 4);
    expect(p.model[14]).toBeCloseTo(layerZ(w.layer), 4);
  });
  const [x, y] = at.get(1)!;
  expect(s.pick({ from: [x, y, 100], dir: [0, 0, -1] })).toBe(2);
  expect(s.pick({ from: [x, y + 500, 100], dir: [0, 0, -1] })).toBeNull();
});
