/**
 * Draws the app icon from the app's own gear geometry and writes three SVGs: the
 * favicon, a square one for iOS and a maskable one. The PNGs in public/icons are renders of these.
 *
 *   node scripts/icons.ts <out-dir>
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gearPath, meshPhase } from '../src/core/gear.ts';

const out = process.argv[2] ?? 'public/icons';
const deg = (r: number): number => (r * 180) / Math.PI;

function icon(scale: number, radius: number): string {
  const bearing = -0.72;
  const m = 15.5;
  const [a, b] = [20, 9];
  const dist = ((a + b) / 2) * m;
  const gear = (t: number, x: number, y: number, rot: number, spokes: number, fill: string) =>
    `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg(rot).toFixed(2)})" ` +
    `d="${gearPath(t, m, spokes)}" fill="${fill}" fill-rule="evenodd"/>`;
  const x = dist * Math.cos(bearing);
  const y = dist * Math.sin(bearing);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8dc9d"/>` +
    `<stop offset=".55" stop-color="#d7a44c"/><stop offset="1" stop-color="#9c6b22"/></linearGradient></defs>` +
    `<rect width="512" height="512" rx="${radius}" fill="#12252a"/>` +
    `<g transform="translate(256 256) scale(${scale}) translate(${(-x * 0.42).toFixed(1)} ${(-y * 0.42).toFixed(1)})">` +
    gear(a, 0, 0, 0, 5, 'url(#g)') +
    gear(b, x, y, meshPhase(a, 0, b, bearing), 0, '#7cc9b4') +
    `</g></svg>\n`
  );
}

writeFileSync(join(out, 'icon.svg'), icon(0.98, 96));
writeFileSync(join(out, 'icon-square.svg'), icon(0.9, 0));
writeFileSync(join(out, 'icon-maskable.svg'), icon(0.74, 0));
