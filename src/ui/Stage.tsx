import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Camera, type Ray } from '../gl/camera';
import type { Vec3 } from '../gl/math';
import { Renderer, type Part } from '../gl/renderer';
import { reducedMotion } from './motion';

/** What a screen gives the stage to show, and how it reacts to fingers. */
export interface Show {
  parts: readonly Part[];
  focus: { at: Vec3; radius: number };
  /** Moves things on by dt seconds. Return true while there is something to animate. */
  frame?(dt: number): boolean;
  /** A finger came down. Return true to take the drag instead of moving the camera. */
  grab?(ray: Ray): boolean;
  drag?(ray: Ray): void;
  release?(): void;
  tap?(ray: Ray): void;
}

export interface StageHandle {
  renderer: Renderer;
  camera: Camera;
  /** Asks for a redraw. */
  invalidate(): void;
  /** Glides the camera to take in the current show. */
  reframe(instant?: boolean): void;
}

interface Props {
  /** Called once the canvas is ready. */
  onReady(stage: StageHandle): void;
  /** Called instead when this device can't draw in 3D. */
  onFail?(): void;
  /** The thing to show right now. Read on every frame, so it can be swapped freely. */
  show: { current: Show | null };
  /** What the picture shows, for people who can't see it. */
  label: string;
  pitch?: number;
  /** Shown when the device can't draw in 3D. */
  fallback?: ComponentChildren;
  /** Pixels at the bottom covered by panels, which the camera keeps the machine clear of. */
  insetBottom?: number;
}

/** The 3D view: owns the canvas, the camera, the frame loop and the gestures. */
export function Stage({ onReady, onFail, show, label, pitch, fallback, insetBottom = 0 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const inset = useRef(insetBottom);
  inset.current = insetBottom;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = Renderer.create(canvas);
    if (!renderer) {
      setFailed(true);
      onFail?.();
      return;
    }
    const camera = new Camera();
    if (pitch) camera.pitch = pitch;

    let frame = 0;
    let last = 0;
    let dirty = true;
    let glide: { at: Vec3; distance: number } | null = null;

    const loop = (now: number): void => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = show.current;
      if (!s) return;
      if (renderer.resize()) dirty = true;
      camera.aspect = canvas.width / canvas.height;
      if (glide) {
        const k = reducedMotion.peek() ? 1 : 1 - Math.exp(-dt * 9);
        camera.target = camera.target.map((v, i) => v + (glide!.at[i]! - v) * k) as Vec3;
        camera.distance += (glide.distance - camera.distance) * k;
        const left = Math.hypot(...camera.target.map((v, i) => glide!.at[i]! - v));
        if (left < 0.05 && Math.abs(glide.distance - camera.distance) < 0.05) glide = null;
        dirty = true;
      }
      if (s.frame?.(dt)) dirty = true;
      if (!dirty) return;
      dirty = false;
      renderer.draw(s.parts, camera, s.focus);
    };

    const reframe = (instant = false): void => {
      const s = show.current;
      if (!s) return;
      camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      const clear = 1 - Math.min(0.6, inset.current / Math.max(1, canvas.clientHeight));
      const distance = camera.fitDistance(s.focus.radius) / Math.min(1, clear * 1.05);
      const at: Vec3 = [...s.focus.at];
      if (instant || reducedMotion.peek()) {
        glide = null;
        camera.target = at;
        camera.distance = distance;
      } else {
        glide = { at, distance };
      }
      dirty = true;
    };

    const invalidate = (): void => {
      dirty = true;
    };
    renderer.onStale = invalidate;

    // Gestures: one finger orbits, or drags whatever the show takes hold of. Two fingers pinch
    // and pan. A touch that barely moves is a tap.
    const fingers = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; time: number } | null = null;
    let held = false;
    let moved = false;

    const rayAt = (x: number, y: number): Ray => {
      const box = canvas.getBoundingClientRect();
      return camera.ray(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
    };

    const down = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && e.button > 1) return;
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) {
        start = { x: e.clientX, y: e.clientY, time: e.timeStamp };
        moved = false;
        held = show.current?.grab?.(rayAt(e.clientX, e.clientY)) ?? false;
      } else {
        if (held) show.current?.release?.();
        held = false;
        moved = true;
      }
      glide = null;
    };

    const move = (e: PointerEvent): void => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.x;
      const dy = e.clientY - f.y;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7) moved = true;
      if (!moved) return;
      if (fingers.size === 1) {
        if (held) show.current?.drag?.(rayAt(e.clientX, e.clientY));
        else if (e.shiftKey) camera.pan(dx, dy, canvas.clientHeight);
        else camera.orbit(dx, dy);
      } else {
        const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(f.x - other.x, f.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 1 && after > 1) camera.zoom(before / after);
        camera.pan(dx / 2, dy / 2, canvas.clientHeight);
      }
      f.x = e.clientX;
      f.y = e.clientY;
      dirty = true;
    };

    const up = (e: PointerEvent): void => {
      if (!fingers.delete(e.pointerId)) return;
      if (held && fingers.size === 0) {
        held = false;
        show.current?.release?.();
      }
      const quick = start && e.timeStamp - start.time < 600;
      if (!moved && quick && e.type === 'pointerup') {
        show.current?.tap?.(rayAt(e.clientX, e.clientY));
      }
      if (fingers.size === 0) start = null;
      dirty = true;
    };

    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      glide = null;
      // Firefox counts a mouse wheel in lines instead of pixels.
      const pixels = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 32 : e.deltaY;
      camera.zoom(Math.exp(pixels * 0.0012));
      dirty = true;
    };

    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });

    const turned = new ResizeObserver(() => reframe(true));
    turned.observe(canvas);

    onReady({ renderer, camera, invalidate, reframe });
    frame = requestAnimationFrame((now) => {
      last = now;
      loop(now);
    });
    return () => {
      cancelAnimationFrame(frame);
      turned.disconnect();
      renderer.dispose();
    };
    // The stage lives as long as its screen: everything that changes is read through refs.
  }, []);

  if (failed) return <div class="stage stage-fallback">{fallback}</div>;
  return <canvas ref={canvasRef} class="stage" role="img" aria-label={label} />;
}
