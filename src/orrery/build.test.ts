import { describe, expect, it } from 'vitest';
import { makePoser, solve } from '../core/mechanism';
import { toNumber } from '../core/rational';
import { commissionById } from '../game/commissions';
import type { FittedTrain, OrreryBody } from '../game/progress';
import { plateById } from '../game/plates';
import { thriftiest } from '../game/solver';
import {
  angleDiff,
  J2000,
  moonLongitude,
  orbit,
  planetLongitude,
  type Planet,
} from '../sky/ephemeris';
import { buildOrrery, TUBES, turnsBetween } from './build';

const DEG = 180 / Math.PI;

/** What a player would fit: the solver's trains at a given level of accuracy. */
function trains(years: number, slotted: boolean): Partial<Record<OrreryBody, FittedTrain>> {
  const out: Partial<Record<OrreryBody, FittedTrain>> = {};
  const jobs = {
    mercury: 'mercury',
    venus: 'venus',
    moon: 'lunar',
    mars: 'mars',
    jupiter: 'jupiter',
    saturn: 'saturn',
  };
  for (const [body, id] of Object.entries(jobs)) {
    const c = commissionById(id)!;
    const f = thriftiest(c, c.goals[0]!, plateById('hindley').counts, years)!;
    const driven = [...f.train.driven].reverse();
    const o = body === 'moon' ? null : orbit(body as Planet);
    out[body as OrreryBody] = {
      pairs: f.train.drivers.map((d, i) => [d, driven[i]!]),
      years,
      slot:
        slotted && o && body !== 'venus' && body !== 'saturn'
          ? { offset: 2 * o.eccentricity, direction: Math.round(o.perihelion) }
          : undefined,
    };
  }
  return out;
}

describe('the grand orrery', () => {
  it.each([
    [25, false],
    [100, false],
    [300, true],
  ])('fits every train that stays true for %i years (slotted: %s)', (years, slotted) => {
    const fitted = trains(years, slotted);
    const o = buildOrrery(fitted, J2000);
    expect(o.left).toEqual([]);
    expect(o.fittings.map((f) => f.body)).toEqual(TUBES);

    const s = solve(o.machine);
    if (!s.ok) throw new Error(`${s.reason} at ${s.arbor}`);
    const { machine } = o;
    // Every pair of wheels that should mesh is exactly the right distance apart.
    for (const [i, j] of machine.meshes) {
      const [a, b] = [machine.wheels[i]!, machine.wheels[j]!];
      const [p, q] = [machine.arbors[a.arbor]!, machine.arbors[b.arbor]!];
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(
        ((a.teeth + b.teeth) / 2) * a.module!,
        6,
      );
    }

    const poser = makePoser(machine, s.rates);
    const ang = new Float64Array(machine.arbors.length);
    const error = (jd: number, body: OrreryBody): number => {
      poser.angles(turnsBetween(J2000, jd), ang);
      const f = o.fittings.find((x) => x.body === body)!;
      const truth = body === 'moon' ? moonLongitude(jd) : planetLongitude(body, jd);
      return Math.abs(angleDiff(ang[f.arbor]! * DEG, truth));
    };
    // Set right on the day it's built...
    for (const body of TUBES) expect(error(J2000, body)).toBeLessThan(0.6);
    // ...and a slotted Mars is still close most of a lap later, where a plain one can't be.
    const later = [200, 340, 500, 900, 2000].map((d) => error(J2000 + d, 'mars'));
    if (slotted) expect(Math.max(...later)).toBeLessThan(1.2);
    else expect(Math.max(...later)).toBeGreaterThan(5);
  });

  it('drives the Moon at its own speed while the Earth’s arm carries it round', () => {
    const o = buildOrrery(trains(25, false), J2000);
    const s = solve(o.machine);
    if (!s.ok) throw new Error(s.reason);
    const moon = o.fittings.find((f) => f.body === 'moon')!;
    expect(s.rates[moon.arbor]).toEqual(s.rates[moon.tubeArbor]);
    expect(toNumber(s.rates[moon.arbor]![0]!)).toBeCloseTo(13.369, 2);
  });

  it('puts each pin in its slot, and the Moon where its tube points', () => {
    const fitted = trains(300, true);
    fitted.moon!.slot = { offset: 0.1, direction: 50 };
    const o = buildOrrery(fitted, J2000);
    const s = solve(o.machine);
    if (!s.ok) throw new Error(s.reason);
    const poser = makePoser(o.machine, s.rates);
    const ang = new Float64Array(o.machine.arbors.length);
    expect(o.machine.slots!.length).toBe(4);
    for (const turns of [0, 0.4, 3.1]) {
      poser.angles(turns, ang);
      for (const { from, to } of o.machine.slots!) {
        const f = o.fittings.find((x) => x.tubeArbor === to)!;
        const p = o.machine.arbors[from]!;
        const x = p.x + f.pinRadius * Math.cos(ang[from]!);
        const y = p.y + f.pinRadius * Math.sin(ang[from]!);
        expect(Math.cos(Math.atan2(y, x) - ang[to]!)).toBeCloseTo(1, 12);
      }
      const moon = o.fittings.find((f) => f.body === 'moon')!;
      expect(ang[moon.arbor]).toBeCloseTo(ang[moon.tubeArbor]!, 9);
    }
    expect(Math.max(...o.machine.wheels.map((w) => w.layer))).toBe(o.relay);
  });

  it('treats a slot with no offset as a plain coupling', () => {
    const plain = trains(25, false);
    const slotted = structuredClone(plain);
    slotted.mars!.slot = { offset: 0, direction: 336 };
    expect(buildOrrery(slotted, J2000)).toEqual(buildOrrery(plain, J2000));
  });

  it('works with nothing fitted but the Earth that comes with the frame', () => {
    const o = buildOrrery({}, J2000);
    expect(o.fittings.map((f) => f.body)).toEqual(['earth']);
    expect(solve(o.machine).ok).toBe(true);
  });

  it('keeps the plain Earth when the player’s own train won’t go in', () => {
    // A last wheel of six teeth is too small to go round the Earth's tube.
    const earth: FittedTrain = { pairs: [[400, 6]], years: 1 };
    const o = buildOrrery({ ...trains(25, false), earth }, J2000);
    expect(o.left).toEqual(['earth']);
    expect(o.fittings.map((f) => f.body)).toEqual(TUBES);
    expect(solve(o.machine).ok).toBe(true);
  });
});
