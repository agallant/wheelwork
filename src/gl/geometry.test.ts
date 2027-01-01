import { describe, expect, it } from 'vitest';
import { tipRadius } from '../core/gear';
import { Camera, hitPlane } from './camera';
import { cross, dot, normalize, sub3, type Vec3 } from './math';
import {
  barMesh,
  gearMesh,
  handMesh,
  ringGearMesh,
  ringMesh,
  rodMesh,
  sphereMesh,
  type MeshData,
} from './meshes';

const point = (m: MeshData, i: number, at = 0): Vec3 => [
  m.vertices[i * 6 + at]!,
  m.vertices[i * 6 + at + 1]!,
  m.vertices[i * 6 + at + 2]!,
];

describe('meshes', () => {
  it.each([
    ['rod', rodMesh()],
    ['bar', barMesh()],
    ['hand', handMesh()],
    ['sphere', sphereMesh()],
    ['disc', ringMesh(0, 0.02)],
    ['washer', ringMesh(0.8, 0.05)],
    ['pinion', gearMesh(10)],
    ['wheel', gearMesh(64)],
    ['big wheel', gearMesh(240)],
    ['ring gear', ringGearMesh(60)],
  ])('every face of a %s is turned the way its normals point', (_, m) => {
    let [wrong, all] = [0, 0];
    for (let t = 0; t < m.indices.length; t += 3) {
      const [i, j, k] = [m.indices[t]!, m.indices[t + 1]!, m.indices[t + 2]!];
      const face = cross(sub3(point(m, j), point(m, i)), sub3(point(m, k), point(m, i)));
      if (Math.hypot(...face) < 1e-7) continue;
      all += Math.hypot(...face);
      const turned = [i, j, k].every((v) => dot(normalize(face), point(m, v, 3)) > 0.2);
      if (!turned) wrong += Math.hypot(...face);
    }
    expect(m.vertices.every(Number.isFinite)).toBe(true);
    // Small pinions have straight flanks, where the top folds over itself by less than the bevel.
    expect(wrong / all).toBeLessThan(0.01);
  });

  it('draws a wheel as wide as the game says it is', () => {
    const m = gearMesh(40);
    let reach = 0;
    for (let i = 0; i < m.vertices.length / 6; i++) {
      const [x, y] = point(m, i);
      reach = Math.max(reach, Math.hypot(x, y));
    }
    expect(reach).toBeCloseTo(tipRadius(40), 4);
  });
});

describe('the camera', () => {
  it('finds the spot on the bench under a finger', () => {
    const c = new Camera();
    c.aspect = 0.6;
    c.orbit(130, -40);
    const spot: Vec3 = [12, -7, 5];
    // Project the spot to the screen, then go back along the ray.
    const m = c.matrix();
    const [x, y, , w] = [0, 1, 2, 3].map(
      (r) => m[r]! * spot[0] + m[4 + r]! * spot[1] + m[8 + r]! * spot[2] + m[12 + r]!,
    ) as [number, number, number, number];
    const hit = hitPlane(c.ray(x / w, y / w), spot[2])!;
    expect(hit[0]).toBeCloseTo(spot[0], 3);
    expect(hit[1]).toBeCloseTo(spot[1], 3);
  });

  it('never goes under the bench, or hits it when looking up', () => {
    const c = new Camera();
    c.orbit(0, -9999);
    expect(c.eye[2]).toBeGreaterThan(0);
    expect(hitPlane({ from: [0, 0, 5], dir: [0, 0, 1] }, 0)).toBeNull();
  });
});
