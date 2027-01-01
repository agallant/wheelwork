/**
 * Involute spur gear geometry. Everything here is in units of the gear's module (pitch diameter
 * divided by tooth count), so a wheel's pitch radius is simply `teeth / 2`. Multiply by the
 * module to get millimetres.
 *
 * A wheel at rotation 0 has a tooth centred on the +x axis.
 */

const TAU = Math.PI * 2;

/** Standard 20 degree pressure angle: the angle at which teeth push on each other. */
export const PRESSURE_ANGLE = (20 * Math.PI) / 180;
export const ADDENDUM = 1;
export const DEDENDUM = 1.25;

export const pitchRadius = (teeth: number): number => teeth / 2;
export const tipRadius = (teeth: number): number => teeth / 2 + ADDENDUM;
export const rootRadius = (teeth: number): number => teeth / 2 - DEDENDUM;

/** The involute function: how far a flank has curved away from its start at pressure angle a. */
const inv = (a: number): number => Math.tan(a) - a;

/**
 * Half the angular width of a tooth at radius r, for an external gear.
 * `backlash` narrows every tooth by that many modules, measured along the pitch circle.
 */
export function toothHalfAngle(teeth: number, r: number, backlash = 0): number {
  const rp = pitchRadius(teeth);
  const rb = rp * Math.cos(PRESSURE_ANGLE);
  const atPitch = Math.PI / (2 * teeth) - backlash / (2 * rp);
  const a = r <= rb ? 0 : Math.acos(rb / r);
  return Math.max(0, atPitch + inv(PRESSURE_ANGLE) - inv(a));
}

export interface PolarPoint {
  r: number;
  a: number;
}

/**
 * The outline of a whole gear as polar points, counter-clockwise, starting in the gap before
 * tooth 0. `steps` is the number of points along each flank.
 */
export function gearOutline(teeth: number, steps = 4, backlash = 0.06): PolarPoint[] {
  const rf = rootRadius(teeth);
  const ra = tipRadius(teeth);
  const rb = pitchRadius(teeth) * Math.cos(PRESSURE_ANGLE);
  const start = Math.max(rb, rf);

  const flank: PolarPoint[] = [];
  const atRoot = toothHalfAngle(teeth, start, backlash);
  // Where the root circle lies inside the base circle there is no involute, so the flank runs
  // straight in towards the centre.
  if (start > rf) flank.push({ r: rf, a: atRoot });
  for (let i = 0; i < steps; i++) {
    const r = start + ((ra - start) * i) / (steps - 1);
    flank.push({ r, a: toothHalfAngle(teeth, r, backlash) });
  }

  const out: PolarPoint[] = [];
  const pitch = TAU / teeth;
  for (let t = 0; t < teeth; t++) {
    const c = t * pitch;
    for (const p of flank) out.push({ r: p.r, a: c - p.a });
    for (let i = flank.length - 1; i >= 0; i--) out.push({ r: flank[i]!.r, a: c + flank[i]!.a });
  }
  return out;
}

/** Positive remainder: mod(-1, 5) is 4. */
export const mod = (x: number, m: number): number => ((x % m) + m) % m;

/**
 * The rotation wheel B needs so its gaps receive wheel A's teeth.
 *
 * @param bearing direction from A's centre to B's centre, in radians
 * @returns B's rotation, in [0, one tooth pitch)
 */
export function meshPhase(
  teethA: number,
  rotationA: number,
  teethB: number,
  bearing: number,
): number {
  // Where the line of centres falls within A's tooth pitch, as a fraction of a tooth.
  const u = ((bearing - rotationA) * teethA) / TAU;
  // Seen from B, the same line must fall half a tooth out of step.
  const v = 0.5 - u;
  return mod(bearing + Math.PI - (v * TAU) / teethB, TAU / teethB);
}

/** An SVG path for a wheel with a centre bore and `spokes` crossings, scaled by `module`. */
export function gearPath(teeth: number, module: number, spokes = 5): string {
  const f = (n: number): string => n.toFixed(2);
  const xy = (r: number, a: number): string =>
    `${f(r * module * Math.cos(a))} ${f(r * module * Math.sin(a))}`;
  const ring = (r: number): string =>
    `M${xy(r, 0)}A${f(r * module)} ${f(r * module)} 0 1 0 ${xy(r, Math.PI)}` +
    `A${f(r * module)} ${f(r * module)} 0 1 0 ${xy(r, 0)}Z`;

  const pts = gearOutline(teeth);
  let d = `M${pts.map((p) => xy(p.r, p.a)).join('L')}Z`;
  const rf = rootRadius(teeth);
  const hub = Math.max(1.6, rf * 0.2);
  d += ring(hub * 0.5);

  const inner = hub + 0.2;
  const outer = rf - Math.max(1.6, rf * 0.12);
  if (spokes > 0 && outer > inner + 2.5) {
    const half = Math.max(0.55, rf * 0.035);
    for (let s = 0; s < spokes; s++) {
      const from = (s * TAU) / spokes;
      const to = ((s + 1) * TAU) / spokes;
      const ai = Math.asin(Math.min(0.9, half / inner));
      const ao = Math.asin(half / outer);
      if (from + ai >= to - ai) continue;
      const big = f(outer * module);
      const small = f(inner * module);
      d +=
        `M${xy(inner, from + ai)}A${small} ${small} 0 0 1 ${xy(inner, to - ai)}` +
        `L${xy(outer, to - ao)}A${big} ${big} 0 0 0 ${xy(outer, from + ao)}Z`;
    }
  }
  return d;
}
