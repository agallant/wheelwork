import { describe, expect, it } from 'vitest';
import {
  gearOutline,
  meshPhase,
  mod,
  PRESSURE_ANGLE,
  rootRadius,
  tipRadius,
  toothHalfAngle,
} from './gear';

const TAU = Math.PI * 2;

/** Is the polar point (r, a) inside the metal of a gear turned by `rotation`? */
function inMetal(teeth: number, rotation: number, r: number, a: number): boolean {
  if (r <= rootRadius(teeth)) return true;
  if (r > tipRadius(teeth)) return false;
  const pitch = TAU / teeth;
  const off = mod(a - rotation + pitch / 2, pitch) - pitch / 2;
  return Math.abs(off) < toothHalfAngle(teeth, r, 0.06);
}

describe('gear outline', () => {
  it('goes once round, counter-clockwise, without doubling back', () => {
    for (const teeth of [6, 12, 41, 60, 223]) {
      const pts = gearOutline(teeth);
      for (let i = 1; i < pts.length; i++) {
        expect(pts[i]!.a).toBeGreaterThanOrEqual(pts[i - 1]!.a - 1e-12);
      }
      expect(pts.at(-1)!.a - pts[0]!.a).toBeLessThan(TAU);
    }
  });

  it('has teeth half a pitch wide at the pitch circle', () => {
    expect(toothHalfAngle(40, 20)).toBeCloseTo(Math.PI / 80, 12);
  });

  it('has teeth that taper towards the tip', () => {
    expect(toothHalfAngle(40, 21)).toBeLessThan(toothHalfAngle(40, 20));
    expect(Math.cos(PRESSURE_ANGLE)).toBeCloseTo(0.9397, 4);
  });
});

describe('meshing', () => {
  // The real requirement: two wheels at the right distance never occupy the same space, at any
  // point of their rotation. Sampled over A's teeth, in B's frame.
  it.each([
    [40, 60, 0.3],
    [30, 30, 2.1],
    [64, 18, -1.2],
    [127, 32, 4],
  ])('wheels of %i and %i teeth turn without colliding', (na, nb, bearing) => {
    const dist = (na + nb) / 2;
    const b0 = meshPhase(na, 0, nb, bearing);
    for (let step = 0; step < 24; step++) {
      const ra = (step / 24) * (TAU / na);
      const rb = b0 - (ra * na) / nb;
      for (const p of gearOutline(na, 6)) {
        // Pull the point in a hair so touching flanks don't count as overlap.
        const r = p.r - 0.02;
        const x = r * Math.cos(p.a + ra) - dist * Math.cos(bearing);
        const y = r * Math.sin(p.a + ra) - dist * Math.sin(bearing);
        expect(inMetal(nb, rb, Math.hypot(x, y), Math.atan2(y, x))).toBe(false);
      }
    }
  });
});
