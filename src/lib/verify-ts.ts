export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const MU = 398600.4418;
const R_E = 6371;

interface OrbitalState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Deriv {
  dx: number;
  dy: number;
  dvx: number;
  dvy: number;
}

function accel(x: number, y: number): { ax: number; ay: number } {
  const r2 = x * x + y * y;
  const r = Math.sqrt(r2);
  const k = -MU / (r2 * r);
  return { ax: k * x, ay: k * y };
}

function deriv(s: OrbitalState): Deriv {
  const a = accel(s.x, s.y);
  return { dx: s.vx, dy: s.vy, dvx: a.ax, dvy: a.ay };
}

function offset(s: OrbitalState, k: Deriv, scale: number): OrbitalState {
  return {
    x: s.x + scale * k.dx,
    y: s.y + scale * k.dy,
    vx: s.vx + scale * k.dvx,
    vy: s.vy + scale * k.dvy,
  };
}

function rk4Step(s: OrbitalState, dt: number): OrbitalState {
  const k1 = deriv(s);
  const k2 = deriv(offset(s, k1, 0.5 * dt));
  const k3 = deriv(offset(s, k2, 0.5 * dt));
  const k4 = deriv(offset(s, k3, dt));
  const w = dt / 6;
  return {
    x: s.x + w * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
    y: s.y + w * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy),
    vx: s.vx + w * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx),
    vy: s.vy + w * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy),
  };
}

function radiusOf(s: OrbitalState): number {
  return Math.sqrt(s.x * s.x + s.y * s.y);
}

function specificEnergy(s: OrbitalState): number {
  return 0.5 * (s.vx * s.vx + s.vy * s.vy) - MU / radiusOf(s);
}

function checkCircularOrbit(): CheckResult {
  const r0 = 6771;
  const v0 = Math.sqrt(MU / r0);
  const dt = 20;
  const steps = 600;
  let s: OrbitalState = { x: r0, y: 0, vx: 0, vy: v0 };
  let maxDev = 0;
  let sweep = 0;
  let prevAng = Math.atan2(s.y, s.x);
  for (let i = 0; i < steps; i += 1) {
    s = rk4Step(s, dt);
    const dev = Math.abs(radiusOf(s) - r0);
    if (dev > maxDev) maxDev = dev;
    const ang = Math.atan2(s.y, s.x);
    let d = ang - prevAng;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    sweep += d;
    prevAng = ang;
  }
  const totalTime = steps * dt;
  const period = sweep !== 0 ? (2 * Math.PI * totalTime) / sweep : 0;
  const periodTheory = 2 * Math.PI * Math.sqrt((r0 * r0 * r0) / MU);
  const passed = maxDev < 5;
  const detail =
    `r0=${r0} km (altitude ${r0 - R_E} km), v0=${v0.toFixed(4)} km/s, ` +
    `${steps} RK4 steps of dt=${dt} s, max radius deviation ${maxDev.toFixed(4)} km (limit 5 km), ` +
    `angular sweep ${sweep.toFixed(4)} rad over ${totalTime} s, ` +
    `measured period ${period.toFixed(2)} s, theoretical period ${periodTheory.toFixed(2)} s`;
  return { name: "circular_orbit_speed_and_period", passed, detail };
}

function checkEscapeVelocity(): CheckResult {
  const r0 = 6471;
  const vEsc = Math.sqrt((2 * MU) / r0);
  const v0 = 1.001 * vEsc;
  const dt = 60;
  const steps = 40000;
  let s: OrbitalState = { x: r0, y: 0, vx: 0, vy: v0 };
  for (let i = 0; i < steps; i += 1) {
    s = rk4Step(s, dt);
  }
  const rFinal = radiusOf(s);
  const energy = specificEnergy(s);
  const passed = rFinal > 1e6 && energy > 0;
  const detail =
    `r0=${r0} km (altitude ${r0 - R_E} km), v0=${v0.toFixed(4)} km/s ` +
    `(1.001x escape speed ${vEsc.toFixed(4)} km/s), ` +
    `${steps} RK4 steps of dt=${dt} s (${steps * dt} s total), ` +
    `final radius ${rFinal.toExponential(4)} km (need > 1e6 km), ` +
    `specific energy ${energy.toExponential(4)} km^2/s^2 (need > 0)`;
  return { name: "escape_velocity", passed, detail };
}

function checkEnergyConservation(): CheckResult {
  const rp = 7000;
  const ra = 20000;
  const a = (rp + ra) / 2;
  const vp = Math.sqrt(MU * (2 / rp - 1 / a));
  const dt = 60;
  const steps = 7200;
  const s0: OrbitalState = { x: rp, y: 0, vx: 0, vy: vp };
  const e0 = specificEnergy(s0);
  let s = s0;
  let maxDrift = 0;
  for (let i = 0; i < steps; i += 1) {
    s = rk4Step(s, dt);
    const drift = Math.abs((specificEnergy(s) - e0) / e0);
    if (drift > maxDrift) maxDrift = drift;
  }
  const passed = maxDrift < 1e-4;
  const detail =
    `perigee ${rp} km, apogee ${ra} km, vp=${vp.toFixed(4)} km/s, ` +
    `${steps} RK4 steps of dt=${dt} s (${steps * dt} s total), ` +
    `initial energy ${e0.toFixed(6)} km^2/s^2, ` +
    `max relative energy drift ${maxDrift.toExponential(3)} (limit 1e-4)`;
  return { name: "energy_conservation", passed, detail };
}

export function runAnalyticChecks(): CheckResult[] {
  return [checkCircularOrbit(), checkEscapeVelocity(), checkEnergyConservation()];
}
