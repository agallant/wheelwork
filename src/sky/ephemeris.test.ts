import { describe, expect, it } from 'vitest';
import {
  angleDiff,
  calendar,
  J2000,
  jdFromDate,
  moonLongitude,
  orbit,
  PERIOD,
  planetLongitude,
  PLANETS,
  precession,
} from './ephemeris';

// From the JPL Horizons service (heliocentric longitude, ecliptic of J2000), 1600 to 2400.
const DATES = [
  2305447.5, 2341972.5, 2378497, 2415020, 2433282.5, 2451545, 2461041.5, 2488069.5, 2524593.5,
  2597641.5,
];
const HORIZONS = {
  mercury: [
    310.8433, 28.6578, 132.8467, 201.0573, 17.1493, 253.7625, 242.2403, 303.7819, 11.394, 191.7045,
  ],
  venus: [
    114.4406, 312.4572, 149.7575, 343.724, 82.474, 182.5935, 277.0057, 18.3248, 216.0091, 248.3132,
  ],
  mars: [
    121.6367, 172.3998, 225.5836, 287.5351, 147.0516, 359.4411, 283.7883, 66.1744, 121.7901,
    224.6508,
  ],
  jupiter: [
    139.5572, 284.5068, 90.37, 235.8915, 312.17, 36.2922, 108.9653, 189.5933, 340.7401, 287.9918,
  ],
  saturn: [
    207.445, 337.2358, 128.6671, 267.8936, 164.4836, 45.7205, 1.551, 198.5905, 329.5082, 260.4608,
  ],
} as const;
// Geocentric longitudes of the Moon and Sun, on the ecliptic of each date.
const MOON = [
  104.788, 40.0026, 354.6999, 265.297, 61.4154, 223.3238, 66.7156, 157.4116, 96.5065, 324.6341,
];
const SUN = [
  279.9851, 280.7149, 280.939, 279.6434, 280.0048, 280.3689, 280.5686, 280.6042, 280.3263, 279.7753,
];

describe('ephemeris against JPL Horizons', () => {
  it.each(Object.entries(HORIZONS))('%s is within its promised error', (planet, lons) => {
    // Jupiter's pull on Saturn is only roughly modelled by the short element table.
    const limit = planet === 'saturn' ? 0.35 : 0.2;
    lons.forEach((lon, i) => {
      const ours = planetLongitude(planet as keyof typeof HORIZONS, DATES[i]!);
      expect(Math.abs(angleDiff(ours, lon))).toBeLessThan(limit);
    });
  });

  it('puts the Earth opposite the Sun', () => {
    SUN.forEach((lon, i) => {
      const jd = DATES[i]!;
      const earth = lon + 180 - precession(jd);
      expect(Math.abs(angleDiff(planetLongitude('earth', jd), earth))).toBeLessThan(0.05);
    });
  });

  it('the Moon is within a tenth of a degree', () => {
    MOON.forEach((lon, i) => {
      const jd = DATES[i]!;
      expect(Math.abs(angleDiff(moonLongitude(jd), lon - precession(jd)))).toBeLessThan(0.1);
    });
  });
});

describe('periods', () => {
  it('agree with each other', () => {
    const synodic = 1 / (1 / PERIOD.siderealMonth - 1 / PERIOD.siderealYear);
    expect(synodic).toBeCloseTo(PERIOD.synodicMonth, 4);
    const draconic = 1 / (1 / PERIOD.siderealMonth + 1 / PERIOD.lunarNodes);
    expect(draconic).toBeCloseTo(PERIOD.draconicMonth, 4);
    const anomalistic = 1 / (1 / PERIOD.siderealMonth - 1 / PERIOD.lunarApsides);
    expect(anomalistic).toBeCloseTo(PERIOD.anomalisticMonth, 4);
    const sidereal = 1 / (1 + 1 / PERIOD.tropicalYear);
    expect(sidereal).toBeCloseTo(PERIOD.siderealDay, 6);
  });

  it('come out of the orbital elements', () => {
    expect(orbit('earth').periodDays).toBeCloseTo(PERIOD.siderealYear, 2);
    expect(orbit('mars').periodDays).toBeCloseTo(686.98, 2);
    expect(PLANETS.map((p) => orbit(p).periodDays)).toEqual(
      PLANETS.map((p) => orbit(p).periodDays).sort((a, b) => a - b),
    );
  });
});

describe('calendar', () => {
  it('converts Julian dates', () => {
    expect(calendar(J2000)).toEqual({ year: 2000, month: 1, day: 1 });
    expect(calendar(2436116.31)).toEqual({ year: 1957, month: 10, day: 4 });
    expect(calendar(jdFromDate(new Date('2027-01-01T04:00:00Z')))).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it('runs through every day of four centuries without a gap', () => {
    let last = calendar(J2000);
    for (let i = 1; i <= 146097; i++) {
      const c = calendar(J2000 + i);
      if (c.day !== 1) expect(c.day).toBe(last.day + 1);
      last = c;
    }
    expect(last).toEqual({ year: 2400, month: 1, day: 1 });
  });
});
