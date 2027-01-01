/**
 * Where the planets and the Moon really are. Longitudes are in degrees on the ecliptic of J2000,
 * measured against the fixed stars, which is what an orrery's zodiac ring shows.
 *
 * Planets: E. M. Standish's Keplerian elements for 3000 BC to 3000 AD (JPL, "Approximate
 * Positions of the Planets"), good to a fraction of a degree. Moon: the largest terms of the
 * series in Meeus, "Astronomical Algorithms", chapter 47. Both are checked against JPL Horizons
 * in the tests.
 */

export type Planet = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn';
export const PLANETS: readonly Planet[] = [
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
];

export const J2000 = 2451545;
const CENTURY = 36525;
const RAD = Math.PI / 180;

export const norm360 = (x: number): number => ((x % 360) + 360) % 360;
/** The difference between two directions, in (-180, 180]. */
export const angleDiff = (a: number, b: number): number => {
  const d = norm360(a - b);
  return d > 180 ? d - 360 : d;
};

interface Elements {
  /** Each pair is the value at J2000 and its change per century. Angles in degrees. */
  e: [number, number];
  incl: [number, number];
  /** Mean longitude. */
  L: [number, number];
  /** Longitude of perihelion. */
  peri: [number, number];
  node: [number, number];
  /** Slow terms that couple Jupiter and Saturn. */
  extra?: { b: number; c: number; s: number; f: number };
}

const ELEMENTS: Record<Planet, Elements> = {
  mercury: {
    e: [0.20563661, 0.00002123],
    incl: [7.00559432, -0.00590158],
    L: [252.25166724, 149472.67486623],
    peri: [77.45771895, 0.15940013],
    node: [48.33961819, -0.12214182],
  },
  venus: {
    e: [0.00676399, -0.00005107],
    incl: [3.39777545, 0.00043494],
    L: [181.9797085, 58517.8156026],
    peri: [131.76755713, 0.05679648],
    node: [76.67261496, -0.27274174],
  },
  earth: {
    e: [0.01673163, -0.00003661],
    incl: [-0.00054346, -0.01337178],
    L: [100.46691572, 35999.37306329],
    peri: [102.93005885, 0.3179526],
    node: [-5.11260389, -0.24123856],
  },
  mars: {
    e: [0.09336511, 0.00009149],
    incl: [1.85181869, -0.00724757],
    L: [-4.56813164, 19140.29934243],
    peri: [-23.91744784, 0.45223625],
    node: [49.71320984, -0.26852431],
  },
  jupiter: {
    e: [0.0485359, 0.00018026],
    incl: [1.29861416, -0.00322699],
    L: [34.33479152, 3034.90371757],
    peri: [14.27495244, 0.18199196],
    node: [100.29282654, 0.13024619],
    extra: { b: -0.00012452, c: 0.0606406, s: -0.35635438, f: 38.35125 },
  },
  saturn: {
    e: [0.05550825, -0.00032044],
    incl: [2.49424102, 0.00451969],
    L: [50.07571329, 1222.11494724],
    peri: [92.86136063, 0.54179478],
    node: [113.63998702, -0.25015002],
    extra: { b: 0.00025899, c: -0.13434469, s: 0.87320147, f: 38.35125 },
  },
};

/** Solves Kepler's equation and returns the true anomaly, all in radians. */
export function trueAnomaly(meanAnomaly: number, e: number): number {
  const M = meanAnomaly % (2 * Math.PI);
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-12) break;
  }
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
}

/** Heliocentric ecliptic longitude of a planet on Julian date `jd`. */
export function planetLongitude(planet: Planet, jd: number): number {
  const el = ELEMENTS[planet];
  const T = (jd - J2000) / CENTURY;
  const at = ([v, rate]: [number, number]): number => v + rate * T;
  const peri = at(el.peri);
  const node = at(el.node);
  let M = at(el.L) - peri;
  if (el.extra) {
    const { b, c, s, f } = el.extra;
    M += b * T * T + c * Math.cos(f * T * RAD) + s * Math.sin(f * T * RAD);
  }
  // Direction measured along the orbit from the ascending node, then projected on the ecliptic.
  const u = trueAnomaly(norm360(M) * RAD, at(el.e)) + (peri - node) * RAD;
  const lon = Math.atan2(Math.sin(u) * Math.cos(at(el.incl) * RAD), Math.cos(u)) / RAD;
  return norm360(lon + node);
}

/** A planet's orbital facts, for choosing gears and setting a pin and slot. */
export function orbit(planet: Planet): {
  periodDays: number;
  eccentricity: number;
  perihelion: number;
} {
  const el = ELEMENTS[planet];
  return {
    periodDays: (360 * CENTURY) / el.L[1],
    eccentricity: el.e[0],
    perihelion: norm360(el.peri[0]),
  };
}

/** Accumulated precession since J2000, in degrees: how far the equinox has slid along the zodiac. */
export const precession = (jd: number): number => {
  const T = (jd - J2000) / CENTURY;
  return 1.396971 * T + 0.0003086 * T * T;
};

// Meeus table 47.A, terms above 0.01 degrees: multiples of D, M, M', F, then the coefficient.
const MOON_TERMS: readonly [number, number, number, number, number][] = [
  [0, 0, 1, 0, 6.288774],
  [2, 0, -1, 0, 1.274027],
  [2, 0, 0, 0, 0.658314],
  [0, 0, 2, 0, 0.213618],
  [0, 1, 0, 0, -0.185116],
  [0, 0, 0, 2, -0.114332],
  [2, 0, -2, 0, 0.058793],
  [2, -1, -1, 0, 0.057066],
  [2, 0, 1, 0, 0.053322],
  [2, -1, 0, 0, 0.045758],
  [0, 1, -1, 0, -0.040923],
  [1, 0, 0, 0, -0.03472],
  [0, 1, 1, 0, -0.030383],
  [2, 0, 0, -2, 0.015327],
  [0, 0, 1, 2, -0.012528],
  [0, 0, 1, -2, 0.01098],
  [4, 0, -1, 0, 0.010675],
  [0, 0, 3, 0, 0.010034],
];

/** Geocentric ecliptic longitude of the Moon on Julian date `jd`. */
export function moonLongitude(jd: number): number {
  const T = (jd - J2000) / CENTURY;
  const L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) * RAD;
  const M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) * RAD;
  const Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) * RAD;
  const F = (93.272095 + 483202.0175233 * T - 0.0036539 * T * T) * RAD;
  let lon = L;
  for (const [d, m, mp, f, k] of MOON_TERMS) lon += k * Math.sin(d * D + m * M + mp * Mp + f * F);
  return norm360(lon - precession(jd));
}

/** Days between Julian date 0 and the Unix epoch. */
const UNIX_JD = 2440587.5;
export const jdFromDate = (d: Date): number => d.getTime() / 86400000 + UNIX_JD;

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

/** Julian date to the Gregorian calendar, extended both ways. Year 0 is 1 BC. */
export function calendar(jd: number): CalendarDate {
  const z = Math.floor(jd + 0.5);
  const a = z + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: 100 * b + d - 4800 + Math.floor(m / 10),
  };
}

/** The mean periods of the sky, in days. */
export const PERIOD = {
  day: 1,
  /** One turn of the stars overhead. */
  siderealDay: 0.99726956633,
  /** High water to high water. */
  tide: 0.5175250509,
  /** New moon to new moon. */
  synodicMonth: 29.530588861,
  /** Back to the same star. */
  siderealMonth: 27.321661547,
  /** Back to the same node, where eclipses can happen. */
  draconicMonth: 27.212220817,
  /** Closest approach to closest approach. */
  anomalisticMonth: 27.55454988,
  tropicalYear: 365.24219,
  siderealYear: 365.256363,
  /** The nodes of the Moon's orbit going once round against the stars, backwards. */
  lunarNodes: 6793.477,
  /** The Moon's closest point going once round. */
  lunarApsides: 3232.605,
  /** The equinoxes going once round the zodiac, backwards. */
  precession: 25772 * 365.25,
} as const;
