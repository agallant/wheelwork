/** Dresses the orrery's gearwork: tubes, arms, planets, the zodiac ring and its pillars. */
import { angleDiff, moonLongitude, planetLongitude, PERIOD } from '../sky/ephemeris';
import { hitPlane, type Ray } from '../gl/camera';
import { mat4, place, type Vec3 } from '../gl/math';
import { ringMesh } from '../gl/meshes';
import type { Material, Part, Renderer } from '../gl/renderer';
import { BLUED, GILT, STEEL } from '../scene/finish';
import { layerZ, MachineScene } from '../scene/machine-scene';
import type { FittedTrain, OrreryBody } from '../game/progress';
import { ARM, buildOrrery, MOON_ORBIT, SPAN, tubeRadius, turnsBetween } from './build';
import type { Fitting, Orrery } from './build';

const RAD = Math.PI / 180;

const LOOKS: Record<OrreryBody, { radius: number; material: Material }> = {
  mercury: {
    radius: 2.3,
    material: { kind: 'planet', color: [0.36, 0.31, 0.27], color2: [0.18, 0.15, 0.13] },
  },
  venus: {
    radius: 3.4,
    material: { kind: 'planet', color: [0.85, 0.72, 0.45], color2: [0.7, 0.5, 0.24], turned: 1 },
  },
  earth: {
    radius: 3.6,
    material: { kind: 'planet', color: [0.05, 0.19, 0.46], color2: [0.2, 0.36, 0.13] },
  },
  moon: {
    radius: 1.5,
    material: { kind: 'planet', color: [0.72, 0.7, 0.64], color2: [0.42, 0.41, 0.38] },
  },
  mars: {
    radius: 2.9,
    material: { kind: 'planet', color: [0.55, 0.14, 0.05], color2: [0.33, 0.08, 0.04] },
  },
  jupiter: {
    radius: 7,
    material: { kind: 'planet', color: [0.76, 0.56, 0.35], color2: [0.42, 0.2, 0.1], turned: 1 },
  },
  saturn: {
    radius: 5.6,
    material: { kind: 'planet', color: [0.8, 0.64, 0.33], color2: [0.6, 0.43, 0.2], turned: 1 },
  },
};
const LAMP: Material = { kind: 'stone', color: [0.02, 0.35, 0.25] };
const LAMP_GLOW: Vec3 = [0.05, 0.75, 0.5];
const SUN_GLOW: Vec3 = [0.55, 0.28, 0.04];

const RING_IN = 121;
const RING_OUT = 138;
const FONT = '52px Marcellus';

export const trueLongitude = (body: OrreryBody, jd: number): number =>
  body === 'moon' ? moonLongitude(jd) : planetLongitude(body, jd);

/** The grand orrery as something the stage can show. */
export class OrreryScene {
  readonly scene: MachineScene;
  readonly orrery: Orrery;
  readonly focus: { at: Vec3; radius: number };
  /** Height the planets circle at. */
  readonly plane: number;
  private readonly lamps: { f: Fitting; part: Part }[] = [];
  readonly parts: Part[];
  jd: number;

  constructor(
    renderer: Renderer,
    trains: Partial<Record<OrreryBody, FittedTrain>>,
    finish: string,
    /** The day the planets were set to match the sky. */
    readonly epoch: number,
    /** -1 for trains that only come out the right way when the drive turns backwards. */
    private readonly way: 1 | -1 = 1,
  ) {
    const o = (this.orrery = buildOrrery(trains, epoch));
    const deck = layerZ(o.deck);
    const relay = layerZ(o.relay);
    this.plane = relay + 14;
    this.jd = epoch;
    renderer.define('disc', () => ringMesh(0, 0.02, 96));
    renderer.define('zodiac', () => ringMesh(RING_IN / RING_OUT, 2.2 / RING_OUT, 180));
    renderer.define('saturn-ring', () => ringMesh(0.68, 0.03, 72));
    if (!renderer.hasFace('zodiac')) {
      renderer.setFace('zodiac', zodiacFace());
      // Letter it again if the font wasn't there yet.
      if (!document.fonts.check(FONT)) {
        void document.fonts.load(FONT).then(() => {
          renderer.setFace('zodiac', zodiacFace());
          renderer.onStale?.();
        });
      }
    }

    const armZ = (tube: number): number =>
      tube >= 3 ? deck + 0.4 + (6 - tube) * 2.6 : relay + 2.6 + (1 - tube) * 2.6;
    const fitting = new Map(o.fittings.map((f) => [f.tubeArbor, f]));
    const stud = new Map(o.studs.map((s) => [s.arbor, s]));

    this.scene = new MachineScene(renderer, o.machine, {
      finish,
      shaftFor: (i) => {
        if (i === 0) {
          const highest = Math.max(
            ...o.machine.wheels.filter((w) => w.arbor === 0).map((w) => w.layer),
          );
          return { low: 0, high: layerZ(highest) + 0.4, radius: 2 };
        }
        const f = fitting.get(i);
        if (f) {
          const layers = o.machine.wheels.filter((w) => w.arbor === i).map((w) => w.layer);
          const low =
            f.slotLayer === null ? layerZ(Math.min(...layers)) : layerZ(f.slotLayer) + 0.2;
          const high = f.body === 'moon' ? relay + 1.9 : armZ(f.tube) + 1.6;
          return { low, high, radius: tubeRadius(f.tube) };
        }
        const s = stud.get(i);
        if (s) return { low: layerZ(s.low) - 0.5, high: layerZ(s.high) + 2.3, radius: 1.4 };
        return null;
      },
      slotAt: (to) => {
        const f = fitting.get(to)!;
        return { z: layerZ(f.slotLayer!) - 0.9, radius: f.pinRadius };
      },
    });
    const s = this.scene;

    for (const f of o.fittings) this.carry(f, armZ(f.tube), relay);

    // The Sun stays put on a rod through the innermost tube.
    const still = (mesh: string, material: Material, at: Vec3, size: Vec3, glow?: Vec3): Part => {
      const part: Part = {
        mesh,
        material,
        model: place(mat4(), at[0], at[1], at[2], 0, size[0], size[1], size[2]),
        glow,
      };
      s.parts.push(part);
      return part;
    };
    still('rod', GILT, [0, 0, 0], [0.9, 0.9, this.plane]);
    still('sphere', GILT, [0, 0, this.plane], [8, 8, 8], SUN_GLOW);

    // The zodiac stands on six pillars.
    const ringZ = deck + 2;
    still(
      'zodiac',
      { kind: 'dial', color: [0.55, 0.33, 0.1], face: 'zodiac' },
      [0, 0, ringZ],
      [RING_OUT, RING_OUT, RING_OUT],
    );
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) * (Math.PI / 3);
      const r = (RING_IN + RING_OUT) / 2;
      const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
      still('rod', GILT, [x, y, 0], [2, 2, ringZ]);
      still('rod', GILT, [x, y, 0], [4.5, 4.5, 2]);
      still('rod', GILT, [x, y, ringZ - 2.4], [3.4, 3.4, 2.4]);
    }
    still('rod', GILT, [SPAN, 0, 0], [5, 5, 1.2]);
    still('rod', GILT, [0, 0, 0], [9, 9, 1.2]);

    for (const f of o.fittings) {
      const part = still('sphere', LAMP, [0, 0, 0], [1, 1, 1], LAMP_GLOW);
      part.flat = true;
      this.lamps.push({ f, part });
    }

    this.parts = s.parts;
    this.focus = { at: [0, 0, this.plane * 0.45], radius: RING_OUT + 3 };
    const ground = s.parts[0]!;
    ground.material = { ...ground.material, color2: [0, 0, RING_OUT * 2.4] };
    place(ground.model, 0, 0, 0, 0, 5000, 5000, 1);
    this.pose(epoch);
  }

  /** The arm, post and globe for one body. */
  private carry(f: Fitting, armZ: number, relay: number): void {
    const { scene: s, plane } = this;
    const i = f.arbor;
    const look = LOOKS[f.body];
    const moon = f.body === 'moon';
    const length = f.body === 'moon' ? MOON_ORBIT : ARM[f.body];
    const z = moon ? plane - 5.5 : armZ;
    const arm: Part = { mesh: 'bar', material: moon ? GILT : STEEL, model: mat4() };
    s.add(i, arm, (ang, pos) =>
      place(arm.model, pos[i * 2]!, pos[i * 2 + 1]!, z, ang[i]!, length, moon ? 0.9 : 2.2, 1),
    );
    const outward = (mesh: string, material: Material, r: number, at: number, size: Vec3): void => {
      const part: Part = { mesh, material, model: mat4() };
      s.add(i, part, (ang, pos) => {
        const a = ang[i]!;
        const [x, y] = [pos[i * 2]! + r * Math.cos(a), pos[i * 2 + 1]! + r * Math.sin(a)];
        place(part.model, x, y, at, a, size[0], size[1], size[2]);
      });
    };
    if (moon) s.rod(i, relay - 0.6, z + 1, 1.1, GILT);
    const post = moon ? 0.5 : f.body === 'earth' ? 0.7 : 1;
    outward('rod', GILT, length, z, [post, post, plane - z]);
    outward('sphere', look.material, length, plane, [look.radius, look.radius, look.radius]);
    if (f.body === 'saturn') {
      outward(
        'saturn-ring',
        { kind: 'metal', color: [0.8, 0.62, 0.36], rough: 0.5 },
        length,
        plane,
        [11.5, 11.5, 11.5],
      );
    }
    if (f.slotLayer !== null) s.rod(i, armZ + 1, armZ + 2, tubeRadius(f.tube) + 1, BLUED);
  }

  /** The lamps mark the real sky, which a machine from a museum has no need of. */
  showLamps(on: boolean): void {
    for (const { part } of this.lamps) part.hidden = !on;
  }

  get turns(): number {
    return this.way * turnsBetween(this.epoch, this.jd);
  }

  pose(jd: number): void {
    this.jd = jd;
    const s = this.scene;
    s.pose(this.turns);
    for (const { f, part } of this.lamps) {
      const a = trueLongitude(f.body, jd) * RAD;
      const r = f.body === 'moon' ? MOON_ORBIT : ARM[f.body];
      const earth = this.orrery.fittings.find((x) => x.body === 'earth')!.arbor;
      const e = f.body === 'moon' ? s.angles[earth]! : 0;
      const ox = f.body === 'moon' ? ARM.earth * Math.cos(e) : 0;
      const oy = f.body === 'moon' ? ARM.earth * Math.sin(e) : 0;
      const size = f.body === 'moon' ? 0.7 : 1.3;
      const z = this.plane + LOOKS[f.body].radius + size + 1;
      place(part.model, ox + r * Math.cos(a), oy + r * Math.sin(a), z, 0, size, size, size);
    }
  }

  /** Where the machine puts a body, in degrees of ecliptic longitude. */
  shown(f: Fitting): number {
    return this.scene.angles[f.arbor]! / RAD;
  }

  /** Degrees the machine is ahead of the sky; negative when it lags. */
  error(f: Fitting): number {
    return angleDiff(this.shown(f), trueLongitude(f.body, this.jd));
  }

  /** The body under a finger. */
  grab(ray: Ray): Fitting | null {
    const hit = hitPlane(ray, this.plane);
    if (!hit) return null;
    let best: Fitting | null = null;
    let nearest = 10;
    for (const f of this.orrery.fittings) {
      const [x, y] = this.globe(f);
      const d = Math.hypot(hit[0] - x, hit[1] - y);
      if (d < nearest) [best, nearest] = [f, d];
    }
    return best;
  }

  private globe(f: Fitting): [number, number] {
    const a = this.scene.angles[f.arbor]!;
    const r = f.body === 'moon' ? MOON_ORBIT : ARM[f.body];
    const p = this.scene.positions;
    return [p[f.arbor * 2]! + r * Math.cos(a), p[f.arbor * 2 + 1]! + r * Math.sin(a)];
  }

  /** The date the whole machine reaches when a body's arm is pushed towards a finger. */
  push(f: Fitting, ray: Ray, days: number): number {
    const hit = hitPlane(ray, this.plane);
    if (!hit) return this.jd;
    const p = this.scene.positions;
    const bearing = Math.atan2(hit[1] - p[f.arbor * 2 + 1]!, hit[0] - p[f.arbor * 2]!) / RAD;
    return this.jd + (angleDiff(bearing, this.shown(f)) / 360) * days;
  }
}

/** Days a body takes to go round, as far as the sky is concerned. */
export const lap: Record<OrreryBody, number> = {
  mercury: 87.969,
  venus: 224.701,
  earth: PERIOD.siderealYear,
  moon: PERIOD.siderealMonth,
  mars: 686.98,
  jupiter: 4332.59,
  saturn: 10759.22,
};

const SIGNS = [
  'ARIES',
  'TAURUS',
  'GEMINI',
  'CANCER',
  'LEO',
  'VIRGO',
  'LIBRA',
  'SCORPIO',
  'SAGITTARIUS',
  'CAPRICORN',
  'AQUARIUS',
  'PISCES',
];

/** The zodiac ring's enamel. Longitude runs anticlockwise from the +x axis. */
function zodiacFace(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = 2048);
  const g = canvas.getContext('2d')!;
  const half = size / 2;
  g.fillStyle = '#efe4cb';
  g.fillRect(0, 0, size, size);
  g.translate(half, half);
  g.strokeStyle = g.fillStyle = '#2b2418';
  const inner = (RING_IN / RING_OUT) * half;
  for (let d = 0; d < 360; d++) {
    const a = -d * RAD;
    const long = d % 30 === 0 ? half : d % 10 === 0 ? inner + 30 : inner + 18;
    g.lineWidth = d % 30 === 0 ? 5 : 2;
    g.beginPath();
    g.moveTo((inner + 6) * Math.cos(a), (inner + 6) * Math.sin(a));
    g.lineTo((long - 6) * Math.cos(a), (long - 6) * Math.sin(a));
    g.stroke();
  }
  g.font = `${FONT}, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIGNS.forEach((name, i) => {
    const middle = -(i * 30 + 15) * RAD;
    const r = (inner + half) / 2 + 14;
    const step = 42 / r;
    [...name].forEach((letter, k) => {
      const a = middle - (k - (name.length - 1) / 2) * step;
      g.save();
      g.rotate(a);
      g.translate(r, 0);
      g.rotate(-Math.PI / 2);
      g.fillText(letter, 0, 0);
      g.restore();
    });
  });
  return canvas;
}
