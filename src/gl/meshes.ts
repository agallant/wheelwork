/** Triangle meshes for the parts of a machine, built from the same geometry the game uses. */
import { gearOutline, rootRadius } from '../core/gear';

/** Six floats per vertex: position then normal. */
export interface MeshData {
  vertices: Float32Array;
  indices: Uint32Array;
}

const TAU = Math.PI * 2;

class Builder {
  private readonly v: number[] = [];
  private readonly i: number[] = [];

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    this.v.push(x, y, z, nx, ny, nz);
    return this.v.length / 6 - 1;
  }

  /** Two triangles, counter-clockwise seen from outside. */
  quad(a: number, b: number, c: number, d: number): void {
    this.i.push(a, b, c, a, c, d);
  }

  triangle(a: number, b: number, c: number): void {
    this.i.push(a, b, c);
  }

  build(): MeshData {
    return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.i) };
  }
}

/**
 * Sweeps a profile of [radius, height] points round the Z axis. Corners are kept sharp, because
 * every step of the profile gets its own normals.
 */
function lathe(b: Builder, profile: readonly [number, number][], segments: number): void {
  for (let p = 0; p + 1 < profile.length; p++) {
    const [r0, z0] = profile[p]!;
    const [r1, z1] = profile[p + 1]!;
    const len = Math.hypot(r1 - r0, z1 - z0) || 1;
    // The outward side lies to the right of a profile drawn from the bottom up.
    const nr = (z1 - z0) / len;
    const nz = (r0 - r1) / len;
    let prev: [number, number] | null = null;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * TAU;
      const c = Math.cos(a);
      const n = Math.sin(a);
      const lo = b.vertex(r0 * c, r0 * n, z0, nr * c, nr * n, nz);
      const hi = b.vertex(r1 * c, r1 * n, z1, nr * c, nr * n, nz);
      if (prev) b.quad(prev[0], lo, hi, prev[1]);
      prev = [lo, hi];
    }
  }
}

/** A cylinder of radius 1 from z = 0 to z = 1, with a chamfered top. Scale it to size. */
export function rodMesh(): MeshData {
  const b = new Builder();
  lathe(
    b,
    [
      [1, 0],
      [1, 0.97],
      [0.82, 1],
      [0, 1],
    ],
    24,
  );
  return b.build();
}

/** A flat washer with outer radius 1, for collars, dials and rings. */
export function ringMesh(inner: number, height: number, segments = 96): MeshData {
  const b = new Builder();
  const c = Math.min(height * 0.3, (1 - inner) * 0.2);
  const profile: [number, number][] = [
    [1, 0],
    [1, height - c],
    [1 - c, height],
  ];
  if (inner > 0) profile.push([inner + c, height], [inner, height - c], [inner, 0]);
  else profile.push([0, height]);
  lathe(b, profile, segments);
  return b.build();
}

export function sphereMesh(): MeshData {
  const b = new Builder();
  const rows = 24;
  const cols = 40;
  for (let r = 0; r <= rows; r++) {
    const th = (r / rows) * Math.PI;
    for (let c = 0; c <= cols; c++) {
      const ph = (c / cols) * TAU;
      const x = Math.sin(th) * Math.cos(ph);
      const y = Math.sin(th) * Math.sin(ph);
      const z = Math.cos(th);
      const i = b.vertex(x, y, z, x, y, z);
      if (r && c) b.quad(i - cols - 2, i - 1, i, i - cols - 1);
    }
  }
  return b.build();
}

/** A box spanning [0, 1] in x and z and [-0.5, 0.5] in y, for arms and bars. */
export function barMesh(): MeshData {
  const b = new Builder();
  prism(
    b,
    [
      [0, -0.5],
      [1, -0.5],
      [1, 0.5],
      [0, 0.5],
    ],
    0,
    1,
  );
  return b.build();
}

/** A clock hand: a tapering pointer along +x, one unit long, with a round boss at the centre. */
export function handMesh(): MeshData {
  const b = new Builder();
  prism(
    b,
    [
      [-0.28, -0.035],
      [0.66, -0.02],
      [0.66, 0.02],
      [-0.28, 0.035],
    ],
    0,
    0.03,
  );
  prism(
    b,
    [
      [0.66, -0.02],
      [0.72, -0.075],
      [1, 0],
      [0.72, 0.075],
      [0.66, 0.02],
    ],
    0,
    0.03,
  );
  lathe(
    b,
    [
      [0.1, 0],
      [0.1, 0.045],
      [0.075, 0.06],
      [0, 0.06],
    ],
    24,
  );
  return b.build();
}

/** An upright prism over a convex outline given counter-clockwise. No underside is drawn. */
function prism(b: Builder, outline: readonly [number, number][], z0: number, z1: number): void {
  const top = outline.map(([x, y]) => b.vertex(x, y, z1, 0, 0, 1));
  for (let i = 1; i + 1 < top.length; i++) b.triangle(top[0]!, top[i]!, top[i + 1]!);
  outline.forEach(([x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length]!;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (y1 - y0) / l;
    const ny = (x0 - x1) / l;
    b.quad(
      b.vertex(x0, y0, z0, nx, ny, 0),
      b.vertex(x1, y1, z0, nx, ny, 0),
      b.vertex(x1, y1, z1, nx, ny, 0),
      b.vertex(x0, y0, z1, nx, ny, 0),
    );
  });
}

/** How many spokes a clockmaker would leave in a wheel this size. Zero means a solid disc. */
export const spokesFor = (teeth: number): number =>
  teeth < 24 ? 0 : teeth < 44 ? 4 : teeth < 90 ? 5 : 6;

/** Thickness of a wheel, in modules. */
export const WHEEL_THICKNESS = 1.7;

/**
 * A wheel with its base at z = 0, in module units: bevelled involute teeth, a rim, crossings and
 * a raised hub. `bore` is the radius of the hole for the arbor.
 */
export function gearMesh(teeth: number, bore = 1.4, thickness = WHEEL_THICKNESS): MeshData {
  const b = new Builder();
  const h = thickness;
  const bevel = 0.14;
  const steps = teeth > 120 ? 3 : 4;
  const pts = gearOutline(teeth, steps).map((p): [number, number] => [
    p.r * Math.cos(p.a),
    p.r * Math.sin(p.a),
  ]);
  const n = pts.length;
  const spokes = spokesFor(teeth);
  const root = rootRadius(teeth);
  const hub = Math.max(bore + 1.3, Math.min(root * 0.24, bore + 4));
  const rim = spokes ? root - Math.max(1.5, root * 0.1) : bore;

  // Outward normal of each edge, then the inset outline that the bevel rises to.
  const edge = pts.map(([x0, y0], i): [number, number] => {
    const [x1, y1] = pts[(i + 1) % n]!;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    return [(y1 - y0) / l, (x0 - x1) / l];
  });
  const inset = pts.map(([x, y], i): [number, number] => {
    const [ax, ay] = edge[(i + n - 1) % n]!;
    const [bx, by] = edge[i]!;
    // Move in along both edges, limited so that sharp corners don't shoot off.
    const k = bevel / Math.max(0.5, 1 + ax * bx + ay * by);
    return [x - (ax + bx) * k, y - (ay + by) * k];
  });

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [nx, ny] = edge[i]!;
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[j]!;
    const [u0, v0] = inset[i]!;
    const [u1, v1] = inset[j]!;
    b.quad(
      b.vertex(x0, y0, 0, nx, ny, 0),
      b.vertex(x1, y1, 0, nx, ny, 0),
      b.vertex(x1, y1, h - bevel, nx, ny, 0),
      b.vertex(x0, y0, h - bevel, nx, ny, 0),
    );
    const s = Math.SQRT1_2;
    b.quad(
      b.vertex(x0, y0, h - bevel, nx * s, ny * s, s),
      b.vertex(x1, y1, h - bevel, nx * s, ny * s, s),
      b.vertex(u1, v1, h, nx * s, ny * s, s),
      b.vertex(u0, v0, h, nx * s, ny * s, s),
    );
    // The top face: from the teeth in to the inside of the rim.
    const a0 = Math.atan2(y0, x0);
    const a1 = Math.atan2(y1, x1);
    b.quad(
      b.vertex(rim * Math.cos(a0), rim * Math.sin(a0), h, 0, 0, 1),
      b.vertex(u0, v0, h, 0, 0, 1),
      b.vertex(u1, v1, h, 0, 0, 1),
      b.vertex(rim * Math.cos(a1), rim * Math.sin(a1), h, 0, 0, 1),
    );
  }

  if (!spokes) {
    // A pinion is solid, with a collar round the arbor.
    lathe(
      b,
      [
        [hub * 0.86, h],
        [hub * 0.86, h + 0.35],
        [bore, h + 0.35],
      ],
      32,
    );
    return b.build();
  }

  lathe(
    b,
    [
      [rim, h],
      [rim, 0],
    ],
    72,
  );
  lathe(
    b,
    [
      [hub, 0],
      [hub, h + 0.25],
      [hub - 0.2, h + 0.45],
      [bore, h + 0.45],
    ],
    36,
  );
  const wide = Math.max(0.85, root * 0.05);
  const narrow = wide * 0.66;
  for (let s = 0; s < spokes; s++) {
    const a = ((s + 0.5) / spokes) * TAU;
    const c = Math.cos(a);
    const k = Math.sin(a);
    const at = (x: number, y: number): [number, number] => [x * c - y * k, x * k + y * c];
    prism(
      b,
      [at(hub * 0.9, -wide), at(rim + 0.4, -narrow), at(rim + 0.4, narrow), at(hub * 0.9, wide)],
      h * 0.12,
      h * 0.94,
    );
  }
  return b.build();
}

/** A ring gear: teeth on the inside, for epicyclic trains. Its outside is a plain circle. */
export function ringGearMesh(teeth: number, thickness = WHEEL_THICKNESS): MeshData {
  const b = new Builder();
  // The space a ring leaves is the shape of a wheel with the same number of teeth.
  const pts = gearOutline(teeth, 4, -0.06);
  const outer = teeth / 2 + 4;
  const h = thickness;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    const [x0, y0] = [p.r * Math.cos(p.a), p.r * Math.sin(p.a)];
    const [x1, y1] = [q.r * Math.cos(q.a), q.r * Math.sin(q.a)];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = -(y1 - y0) / l;
    const ny = -(x0 - x1) / l;
    b.quad(
      b.vertex(x1, y1, 0, nx, ny, 0),
      b.vertex(x0, y0, 0, nx, ny, 0),
      b.vertex(x0, y0, h, nx, ny, 0),
      b.vertex(x1, y1, h, nx, ny, 0),
    );
    b.quad(
      b.vertex(x0, y0, h, 0, 0, 1),
      b.vertex(outer * Math.cos(p.a), outer * Math.sin(p.a), h, 0, 0, 1),
      b.vertex(outer * Math.cos(q.a), outer * Math.sin(q.a), h, 0, 0, 1),
      b.vertex(x1, y1, h, 0, 0, 1),
    );
  }
  lathe(
    b,
    [
      [outer, 0],
      [outer, h],
    ],
    96,
  );
  return b.build();
}
