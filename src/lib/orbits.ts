// Deterministic two-body Keplerian propagator. Pure functions, no dependencies.
// All positions are true ECI (inertial) coordinates in km.

export const MU = 398600.4418; // km^3/s^2, Earth gravitational parameter
export const EARTH_RADIUS_KM = 6371;

const TWO_PI = Math.PI * 2;
const MAX_ECCENTRICITY = 0.9999999;
const KEPLER_ITERATIONS = 12;
const KEPLER_TOLERANCE = 1e-12;

export interface OrbitalElements {
  name: string;
  aKm: number; // semi-major axis
  e: number; // eccentricity
  incDeg: number; // inclination
  raanDeg: number; // right ascension of ascending node
  argpDeg: number; // argument of perigee
  m0Deg: number; // mean anomaly at epoch t=0
  color: string;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface AnglesRad {
  inc: number;
  raan: number;
  argp: number;
}

function degToRad(deg: number): number {
  return Number.isFinite(deg) ? (deg * Math.PI) / 180 : 0;
}

function wrapTwoPi(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  return ((angle % TWO_PI) + TWO_PI) % TWO_PI;
}

function clampEccentricity(e: number): number {
  if (!Number.isFinite(e)) return 0;
  return Math.min(Math.max(e, 0), MAX_ECCENTRICITY);
}

function sanitizeVec(v: Vec3): Vec3 {
  if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) return v;
  return { x: 0, y: 0, z: 0 };
}

function rotationAngles(el: OrbitalElements): AnglesRad {
  return {
    inc: degToRad(el.incDeg),
    raan: degToRad(el.raanDeg),
    argp: degToRad(el.argpDeg),
  };
}

// Mean motion n = sqrt(MU / a^3) in rad/s.
export function meanMotion(aKm: number): number {
  if (!Number.isFinite(aKm) || aKm <= 0) return 0;
  return Math.sqrt(MU / (aKm * aKm * aKm));
}

// Orbital period in seconds, 0 for invalid semi-major axis.
export function periodSeconds(aKm: number): number {
  const n = meanMotion(aKm);
  return n > 0 ? TWO_PI / n : 0;
}

// Newton iteration on Kepler's equation E - e sinE = M, result wrapped to [0, 2pi).
export function solveKepler(M: number, e: number): number {
  const m = wrapTwoPi(M);
  const ecc = clampEccentricity(e);
  let E = m + ecc * Math.sin(m);
  for (let i = 0; i < KEPLER_ITERATIONS; i++) {
    const denom = 1 - ecc * Math.cos(E);
    if (!Number.isFinite(denom) || denom === 0) break;
    const delta = (E - ecc * Math.sin(E) - m) / denom;
    if (!Number.isFinite(delta)) break;
    E -= delta;
    if (Math.abs(delta) < KEPLER_TOLERANCE) break;
  }
  if (!Number.isFinite(E)) return m;
  return wrapTwoPi(E);
}

// Position from eccentric anomaly: perifocal frame rotated into ECI.
function positionFromE(aKm: number, e: number, E: number, ang: AnglesRad): Vec3 {
  const halfE = E / 2;
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(halfE), Math.sqrt(1 - e) * Math.cos(halfE));
  const r = aKm * (1 - e * Math.cos(E));
  const xp = r * Math.cos(nu);
  const yp = r * Math.sin(nu);
  const { inc, raan, argp } = ang;
  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosw = Math.cos(argp);
  const sinw = Math.sin(argp);
  const cosi = Math.cos(inc);
  const sini = Math.sin(inc);
  // Right-handed 3-1-3 rotation Rz(raan) * Rx(inc) * Rz(argp) maps perifocal to ECI.
  const x = xp * (cosO * cosw - sinO * sinw * cosi) - yp * (cosO * sinw + sinO * cosw * cosi);
  const y = xp * (sinO * cosw + cosO * sinw * cosi) - yp * (sinO * sinw - cosO * cosw * cosi);
  const z = xp * (sinw * sini) + yp * (cosw * sini);
  return sanitizeVec({ x, y, z });
}

// ECI position in km at tSeconds after epoch.
export function propagate(el: OrbitalElements, tSeconds: number): Vec3 {
  if (!Number.isFinite(el.aKm) || el.aKm <= 0) return { x: 0, y: 0, z: 0 };
  const t = Number.isFinite(tSeconds) ? tSeconds : 0;
  const e = clampEccentricity(el.e);
  const n = meanMotion(el.aKm);
  const M = wrapTwoPi(degToRad(el.m0Deg) + n * t);
  const E = solveKepler(M, e);
  return positionFromE(el.aKm, e, E, rotationAngles(el));
}

// Closed orbit loop sampled uniformly in eccentric anomaly.
export function orbitPath(el: OrbitalElements, segments = 128): Vec3[] {
  const count = Number.isFinite(segments) && segments >= 2 ? Math.floor(segments) : 128;
  if (!Number.isFinite(el.aKm) || el.aKm <= 0) return [];
  const e = clampEccentricity(el.e);
  const ang = rotationAngles(el);
  const points: Vec3[] = [];
  // Both E = 0 and E = 2pi are sampled so the first and last points coincide.
  for (let i = 0; i <= count; i++) {
    points.push(positionFromE(el.aKm, e, (i / count) * TWO_PI, ang));
  }
  return points;
}

export const SATELLITES: OrbitalElements[] = [
  { name: 'ISS', aKm: 6771, e: 0.0003, incDeg: 51.6, raanDeg: 120, argpDeg: 0, m0Deg: 0, color: '#8be9fd' },
  { name: 'Hubble', aKm: 6918, e: 0.0002, incDeg: 28.5, raanDeg: 45, argpDeg: 0, m0Deg: 90, color: '#8be9fd' },
  { name: 'GPS-1', aKm: 26560, e: 0.01, incDeg: 55, raanDeg: 200, argpDeg: 0, m0Deg: 30, color: '#bd93f9' },
  { name: 'Galileo', aKm: 29600, e: 0.005, incDeg: 56, raanDeg: 310, argpDeg: 0, m0Deg: 180, color: '#bd93f9' },
  { name: 'GOES', aKm: 42164, e: 0.0002, incDeg: 0.1, raanDeg: 0, argpDeg: 0, m0Deg: 60, color: '#ffb86c' },
  { name: 'Tiangong', aKm: 6761, e: 0.0004, incDeg: 41.5, raanDeg: 80, argpDeg: 0, m0Deg: 210, color: '#ffb86c' },
  { name: 'Molniya', aKm: 26560, e: 0.72, incDeg: 63.4, raanDeg: 150, argpDeg: 270, m0Deg: 0, color: '#50fa7b' },
  { name: 'Starlink', aKm: 6921, e: 0.0001, incDeg: 53, raanDeg: 260, argpDeg: 0, m0Deg: 300, color: '#50fa7b' },
];
