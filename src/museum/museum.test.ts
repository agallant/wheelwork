import { describe, expect, it } from 'vitest';
import { averageRates, makePoser, solve } from '../core/mechanism';
import { rat, toNumber } from '../core/rational';
import { buildOrrery } from '../orrery/build';
import { J2000, orbit } from '../sky/ephemeris';
import { antikythera, arborIndex, clearance, PIN_AT, PLAN, places } from './antikythera';
import { EXHIBITS, ferguson, huygens, watt } from './exhibits';

describe('the museum', () => {
  it('can only be put right with the wheel that was lost', () => {
    for (const e of EXHIBITS) {
      expect(e.answer).toBeGreaterThan(e.from);
      expect(e.answer).toBeLessThan(e.to);
      expect(e.blank).not.toBe(e.answer);
      const right = JSON.stringify(e.readouts(e.answer));
      for (let n = e.from; n <= e.to; n++) {
        if (n !== e.answer) expect(JSON.stringify(e.readouts(n))).not.toBe(right);
      }
    }
  });

  it('turns Watt’s flywheel twice a stroke', () => {
    expect(averageRates(watt(40))![2]).toEqual(rat(2));
  });

  it('makes Ferguson’s wheels go back, stop, and go on', () => {
    const r = averageRates(ferguson(19))!;
    expect(r.slice(3)).toEqual([rat(-1, 19), rat(0), rat(1, 21)]);
  });

  it('keeps Huygens’ planets to their real periods, all going the same way', () => {
    const o = buildOrrery(huygens(206), J2000);
    expect(o.left).toEqual([]);
    const s = solve(o.machine);
    if (!s.ok) throw new Error(s.reason);
    for (const f of o.fittings) {
      if (f.body === 'moon') continue;
      const turns = -toNumber(s.rates[f.arbor]![0]!);
      expect((turns * orbit(f.body).periodDays) / 365.256).toBeCloseTo(1, 2);
    }
  });

  it('gives the Antikythera mechanism its known cycles', () => {
    const { machine } = antikythera(127);
    const r = averageRates(machine)!;
    const turns = (a: string): number => toNumber(r[arborIndex(a)]!);
    // The Moon goes the same way as the Sun, 254 times in 19 years.
    expect(r[arborIndex('moon')]).toEqual(rat(254, 19));
    expect(Math.abs(turns('n'))).toBeCloseTo(5 / 19, 9);
    expect(Math.abs(turns('o'))).toBeCloseTo(1 / 4, 9);
    // Four turns of the eclipse dial make a Saros of 6585.32 days.
    expect((4 / Math.abs(turns('g'))) * 365.2422).toBeCloseTo(6585.3, 0);
    // The turntable follows the Moon's closest approach, once in 8.88 years.
    expect(1 / Math.abs(turns('table'))).toBeCloseTo(8.88, 2);
  });

  it('leaves room round every Antikythera wheel, and sets each pair at the right distance', () => {
    expect(clearance(places(PLAN)!)).toBeGreaterThan(1);
    const { machine: m } = antikythera(127);
    const s = solve(m);
    if (!s.ok) throw new Error(s.reason);
    const poser = makePoser(m, s.rates);
    const ang = new Float64Array(m.arbors.length);
    const pos = new Float64Array(m.arbors.length * 2);
    const between = (a: number, b: number): [number, number] => [
      pos[b * 2]! - pos[a * 2]!,
      pos[b * 2 + 1]! - pos[a * 2 + 1]!,
    ];
    for (const turns of [0, 0.3, 2.7, 11]) {
      poser.angles(turns, ang);
      poser.positions(ang, pos);
      for (const [i, j] of m.meshes) {
        const [p, q] = [m.wheels[i]!, m.wheels[j]!];
        expect(Math.hypot(...between(p.arbor, q.arbor))).toBeCloseTo((p.teeth + q.teeth) / 2, 6);
      }
      // The pin really is in the slot.
      const { from, to } = m.slots![0]!;
      const [x, y] = between(to, from);
      const pin = Math.atan2(y + PIN_AT * Math.sin(ang[from]!), x + PIN_AT * Math.cos(ang[from]!));
      expect(Math.cos(pin - ang[to]!)).toBeCloseTo(1, 12);
    }
  });
});
