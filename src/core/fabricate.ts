/** Files for making a machine out of real material: an SVG to cut, and an STL to print. */
import { gearOutline, tipRadius } from './gear';

export interface Cutting {
  /** Millimetres of pitch diameter for each tooth. */
  module: number;
  /** Diameter of the arbor holes, in millimetres. */
  bore: number;
  /** Width the cutter burns away, in millimetres. Zero for a printer. */
  kerf: number;
  /** Thickness of the wheels, in millimetres. Only the STL uses it. */
  thickness: number;
}

export interface PlanArbor {
  x: number;
  y: number;
  reach: number;
  label: string;
  /** Held from a second plate above, because a wheel is in the way below. */
  hung: boolean;
}

export interface Blueprint {
  /** Teeth of every wheel to make, repeats included. */
  wheels: readonly number[];
  /** Arbor centres and how far their wheels reach, in modules. */
  arbors: readonly PlanArbor[];
}

type Point = [number, number];
const MARGIN = 4;

/** A wheel's outline in millimetres, moved outwards by `grow` to make up for the cut. */
export function wheelOutline(teeth: number, module: number, grow = 0): Point[] {
  const pts = gearOutline(teeth).map((p): Point => [
    p.r * module * Math.cos(p.a),
    p.r * module * Math.sin(p.a),
  ]);
  if (!grow) return pts;
  const n = pts.length;
  const normal = pts.map(([x0, y0], i): Point => {
    const [x1, y1] = pts[(i + 1) % n]!;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    return [(y1 - y0) / l, (x0 - x1) / l];
  });
  return pts.map(([x, y], i) => {
    const [ax, ay] = normal[(i + n - 1) % n]!;
    const [bx, by] = normal[i]!;
    const k = grow / Math.max(0.5, 1 + ax * bx + ay * by);
    return [x + (ax + bx) * k, y + (ay + by) * k];
  });
}

interface Placed {
  teeth: number;
  x: number;
  y: number;
}

/** Sets circles out in rows, biggest first. */
export function layOut(
  wheels: readonly number[],
  module: number,
): { placed: Placed[]; width: number; height: number } {
  const sorted = [...wheels].sort((a, b) => b - a);
  const size = (teeth: number): number => 2 * tipRadius(teeth) * module + MARGIN;
  const width = Math.max(300, size(sorted[0] ?? 10) + MARGIN);
  let [x, y, row] = [MARGIN, MARGIN, 0];
  const placed = sorted.map((teeth) => {
    const s = size(teeth);
    if (x + s > width) [x, y, row] = [MARGIN, y + row, 0];
    const at = { teeth, x: x + s / 2, y: y + s / 2 };
    x += s;
    row = Math.max(row, s);
    return at;
  });
  return { placed, width, height: y + row + MARGIN };
}

const f = (n: number): string => n.toFixed(3);
const escape = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** An SVG at full size. Red lines are for cutting, blue ones are for engraving. */
export function toSvg(plan: Blueprint, c: Cutting): string {
  const { placed, width, height } = layOut(plan.wheels, c.module);
  const grow = c.kerf / 2;
  const hole = Math.max(0.1, c.bore / 2 - grow);
  const text = (x: number, y: number, size: number, words: string): string =>
    `<text x="${f(x)}" y="${f(y)}" font-size="${f(size)}" class="mark">${escape(words)}</text>`;

  const wheels = placed.map(({ teeth, x, y }) => {
    const d = wheelOutline(teeth, c.module, grow).map(([px, py]) => `${f(x + px)} ${f(y + py)}`);
    const label = Math.min(5, teeth * c.module * 0.12);
    return [
      `<path class="cut" d="M${d.join('L')}Z"/>`,
      `<circle class="cut" cx="${f(x)}" cy="${f(y)}" r="${f(hole)}"/>`,
      text(x, y + c.bore / 2 + label * 1.1, label, String(teeth)),
    ].join('');
  });

  const sheet = (w: number, h: number, plate: string): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="0 0 ${f(w)} ${f(h)}">
<style>.cut{fill:none;stroke:#f00;stroke-width:0.1}.mark{fill:none;stroke:#00f;stroke-width:0.1;font-family:sans-serif;text-anchor:middle}</style>
${wheels.join('\n')}
${plate}</svg>
`;
  if (!plan.arbors.length) return sheet(width, height, '');
  // The plate with a hole for each arbor, at exactly the right distances apart. Hung arbors go in
  // a second plate the same size. Posts through the corners, clear of every wheel, hold the two
  // in line.
  const two = plan.arbors.some((a) => a.hung);
  const edge = Math.max(8, c.bore * 2);
  const spread = (k: 'x' | 'y'): [number, number] => [
    Math.min(...plan.arbors.map((a) => (a[k] - (two ? a.reach : 0)) * c.module)) - edge,
    Math.max(...plan.arbors.map((a) => (a[k] + (two ? a.reach : 0)) * c.module)) + edge,
  ];
  const [left, right] = spread('x');
  const [top, bottom] = spread('y');
  const [w, h] = [right - left, bottom - top];
  const plate = (arbors: readonly PlanArbor[], name: string, y0: number): string => {
    const drill = (x: number, y: number): string =>
      `<circle class="cut" cx="${f(x)}" cy="${f(y)}" r="${f(hole)}"/>`;
    const [l, r, t, b] = [
      MARGIN + edge / 2,
      MARGIN + w - edge / 2,
      y0 + edge / 2,
      y0 + h - edge / 2,
    ];
    return [
      `<g><rect class="cut" x="${f(MARGIN)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" rx="3"/>`,
      ...arbors.map((a) => {
        const [x, y] = [MARGIN - left + a.x * c.module, y0 - top + a.y * c.module];
        return drill(x, y) + text(x, y + c.bore / 2 + 3.5, 3, a.label);
      }),
      two ? drill(l, t) + drill(r, t) + drill(l, b) + drill(r, b) : '',
      two ? text(MARGIN + w / 2, y0 + 5, 4, name) : '',
      '</g>\n',
    ].join('');
  };
  const standing = plan.arbors.filter((a) => !a.hung);
  const hung = plan.arbors.filter((a) => a.hung);
  return sheet(
    Math.max(width, w + 2 * MARGIN),
    height + (h + MARGIN) * (two ? 2 : 1) + MARGIN,
    plate(standing, 'Bottom plate', height + MARGIN) +
      (two ? plate(hung, 'Top plate', height + h + 2 * MARGIN) : ''),
  );
}

/** Every triangle of one solid wheel: nine numbers each, wound to face outwards. */
export function wheelSolid(teeth: number, c: Cutting, x = 0, y = 0): number[] {
  const outline = wheelOutline(teeth, c.module);
  // The points round the bore are drawn in towards the middle of their tooth. Straight below the
  // outline, they'd be in line with a flank that runs towards the centre, and make triangles with
  // no area. Slicers complain about those.
  const perTooth = outline.length / teeth;
  const bore = outline.map(([px, py], i): Point => {
    const middle = (Math.floor(i / perTooth) * 2 * Math.PI) / teeth;
    const off = Math.atan2(py, px) - middle;
    const a = middle + 0.8 * Math.atan2(Math.sin(off), Math.cos(off));
    return [(c.bore / 2) * Math.cos(a), (c.bore / 2) * Math.sin(a)];
  });
  const h = c.thickness;
  const out: number[] = [];
  // The two sides of a tooth that comes to a point meet in one place.
  const same = (a: number[], b: number[]): boolean => a.every((v, k) => Math.abs(v - b[k]!) < 1e-7);
  const quad = (a: number[], b: number[], d: number[], e: number[]): void => {
    if (!same(a, b) && !same(b, d)) out.push(...a, ...b, ...d);
    if (!same(d, e) && !same(e, a)) out.push(...a, ...d, ...e);
  };
  const at = ([px, py]: Point, z: number): number[] => [x + px, y + py, z];
  outline.forEach((p, i) => {
    const j = (i + 1) % outline.length;
    const q = outline[j]!;
    const [bp, bq] = [bore[i]!, bore[j]!];
    quad(at(p, 0), at(q, 0), at(q, h), at(p, h));
    quad(at(bq, 0), at(bp, 0), at(bp, h), at(bq, h));
    quad(at(bp, h), at(p, h), at(q, h), at(bq, h));
    quad(at(p, 0), at(bp, 0), at(bq, 0), at(q, 0));
  });
  return out;
}

/** A binary STL with every wheel laid flat on the print bed. */
export function toStl(plan: Blueprint, c: Cutting): ArrayBuffer {
  const { placed } = layOut(plan.wheels, c.module);
  const solids = placed.map((p) => wheelSolid(p.teeth, c, p.x, p.y));
  const count = solids.reduce((n, s) => n + s.length / 9, 0);
  const buffer = new ArrayBuffer(84 + count * 50);
  const view = new DataView(buffer);
  view.setUint32(80, count, true);
  let at = 84;
  for (const s of solids) {
    for (let t = 0; t < s.length; t += 9) {
      const e = [0, 1, 2].map((k) => s[t + 3 + k]! - s[t + k]!);
      const g = [0, 1, 2].map((k) => s[t + 6 + k]! - s[t + k]!);
      const n = [
        e[1]! * g[2]! - e[2]! * g[1]!,
        e[2]! * g[0]! - e[0]! * g[2]!,
        e[0]! * g[1]! - e[1]! * g[0]!,
      ];
      const l = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) view.setFloat32(at + k * 4, n[k]! / l, true);
      for (let k = 0; k < 9; k++) view.setFloat32(at + 12 + k * 4, s[t + k]!, true);
      at += 50;
    }
  }
  return buffer;
}
