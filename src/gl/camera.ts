/** An orbiting camera: it circles a point on the bench and never goes below it. */
import {
  cross,
  lookAt,
  multiply,
  normalize,
  perspective,
  sub3,
  type Mat4,
  type Vec3,
} from './math';

export interface Ray {
  from: Vec3;
  dir: Vec3;
}

const FOV = (32 * Math.PI) / 180;
const MIN_PITCH = 0.18;
/** Just short of straight down, where the camera's "up" would become ambiguous. */
const MAX_PITCH = Math.PI / 2 - 0.002;

export class Camera {
  target: Vec3 = [0, 0, 0];
  yaw = -Math.PI / 2;
  pitch = 1.05;
  distance = 200;
  minDistance = 30;
  maxDistance = 900;
  aspect = 1;

  get eye(): Vec3 {
    const c = Math.cos(this.pitch) * this.distance;
    return [
      this.target[0] + c * Math.cos(this.yaw),
      this.target[1] + c * Math.sin(this.yaw),
      this.target[2] + Math.sin(this.pitch) * this.distance,
    ];
  }

  matrix(): Mat4 {
    const view = lookAt(this.eye, this.target, [0, 0, 1]);
    const near = Math.max(1, this.distance * 0.1);
    return multiply(perspective(FOV, this.aspect, near, this.distance * 6 + 400), view);
  }

  orbit(dx: number, dy: number): void {
    this.yaw -= dx * 0.008;
    this.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, this.pitch + dy * 0.008));
  }

  zoom(factor: number): void {
    this.distance = Math.min(this.maxDistance, Math.max(this.minDistance, this.distance * factor));
  }

  /** Slides the view so the bench follows a drag of (dx, dy) pixels. */
  pan(dx: number, dy: number, viewHeight: number): void {
    const scale = (2 * this.distance * Math.tan(FOV / 2)) / viewHeight;
    const right: Vec3 = [-Math.sin(this.yaw), Math.cos(this.yaw), 0];
    const ahead: Vec3 = [-Math.cos(this.yaw), -Math.sin(this.yaw), 0];
    const lift = dy / Math.max(0.35, Math.sin(this.pitch));
    this.target = [
      this.target[0] + (-right[0] * dx + ahead[0] * lift) * scale,
      this.target[1] + (-right[1] * dx + ahead[1] * lift) * scale,
      this.target[2],
    ];
  }

  /** The distance from which a disc of `radius` fills the view, whatever its shape. */
  fitDistance(radius: number): number {
    const half = Math.tan(FOV / 2) * Math.min(1, this.aspect);
    return Math.min(this.maxDistance, Math.max(this.minDistance, (radius / half) * 1.06));
  }

  /** The ray under a point given in normalised device coordinates. */
  ray(nx: number, ny: number): Ray {
    const eye = this.eye;
    const ahead = normalize(sub3(this.target, eye));
    const right = normalize(cross(ahead, [0, 0, 1]));
    const up = cross(right, ahead);
    const t = Math.tan(FOV / 2);
    const sx = nx * t * this.aspect;
    const sy = ny * t;
    return {
      from: eye,
      dir: normalize([
        ahead[0] + right[0] * sx + up[0] * sy,
        ahead[1] + right[1] * sx + up[1] * sy,
        ahead[2] + right[2] * sx + up[2] * sy,
      ]),
    };
  }
}

/** Where a ray crosses the horizontal plane at height z, or null if it never does. */
export function hitPlane(ray: Ray, z: number): [number, number] | null {
  const t = (z - ray.from[2]) / ray.dir[2];
  if (!Number.isFinite(t) || t <= 0) return null;
  return [ray.from[0] + ray.dir[0] * t, ray.from[1] + ray.dir[1] * t];
}
