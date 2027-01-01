/** Colours of the metal finishes sold in the shop, and the other materials in a machine. */
import type { Material } from '../gl/renderer';
import type { Vec3 } from '../gl/math';

interface FinishLook {
  color: Vec3;
  rough: number;
  turned: number;
}

const LOOKS: Record<string, FinishLook> = {
  brass: { color: [0.86, 0.5, 0.14], rough: 0.28, turned: 1 },
  rose: { color: [0.88, 0.43, 0.29], rough: 0.26, turned: 1 },
  silver: { color: [0.78, 0.79, 0.77], rough: 0.42, turned: 0.7 },
  blued: { color: [0.11, 0.2, 0.52], rough: 0.2, turned: 0.9 },
  verdigris: { color: [0.2, 0.43, 0.33], rough: 0.85, turned: 0.15 },
};

/**
 * The metal for one wheel. Neighbouring arbors get slightly different tones so the eye can tell
 * which wheels turn together.
 */
export function wheelMaterial(finish: string, arbor: number): Material {
  const look = LOOKS[finish] ?? LOOKS.brass!;
  const tone = [1, 0.86, 1.08, 0.93, 0.8][arbor % 5]!;
  const warm = [0, 0.05, -0.04, 0.03, -0.02][arbor % 5]!;
  const [r, g, b] = look.color;
  return {
    kind: 'metal',
    color: [Math.min(1, r * tone), g * (tone - warm), b * (tone - warm * 2)],
    rough: look.rough,
    turned: look.turned,
  };
}

export const STEEL: Material = { kind: 'metal', color: [0.55, 0.57, 0.6], rough: 0.22 };
export const BLUED: Material = { kind: 'metal', color: [0.07, 0.15, 0.5], rough: 0.18 };
/** For broad flat plates, which would glare in anything brighter. */
export const DARK: Material = { kind: 'metal', color: [0.1, 0.11, 0.13], rough: 0.4 };
export const GILT: Material = { kind: 'metal', color: [0.95, 0.68, 0.28], rough: 0.16 };
export const RUBY: Material = { kind: 'stone', color: [0.55, 0.02, 0.06] };

/** The bench top: dark leather in a pool of light. */
export const ground = (x: number, y: number, radius: number): Material => ({
  kind: 'ground',
  color: [0.125, 0.2, 0.205],
  color2: [x, y, radius],
});

export const SELECTED: Vec3 = [0.0, 0.1, 0.07];
export const CLASHING: Vec3 = [0.5, 0.04, 0.0];
