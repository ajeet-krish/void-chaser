import * as THREE from "three";

export const SCENE_UNIT_KM = 1000;
export const EARTH_RADIUS_UNITS = 6.371;
export const MOON_ORBIT_UNITS = 384.4;
export const MOON_A_KM = 384400;
export const MOON_THETA0 = 0.6;
export const MOON_N = 2.649e-6;

// Single authority for km to scene units, with true scale reached at Moon distance.
export function warpRadiusKm(rKm: number): number {
  if (!Number.isFinite(rKm) || rKm <= 0) return EARTH_RADIUS_UNITS;
  const r = rKm / SCENE_UNIT_KM;
  // piecewise-linear warp: true to 8000 km, compressed mid-journey, true again at lunar distance
  if (r <= 8) return r;
  if (r <= 100) return 8 + (r - 8) * (60 - 8) / (100 - 8);
  if (r <= 384.4) return 60 + (r - 100) * (384.4 - 60) / (384.4 - 100);
  // Beyond lunar distance the warp stays logarithmic; the log factor 22 is a declared display compression, not physics.
  const over = r - 384.4;
  return 384.4 + Math.log(1 + over) * 22;
}

// Maps physics (x, y) km into scene units, flipping y so scene +z is physics +y.
export function physicsToScene(x: number, y: number, out: THREE.Vector3): THREE.Vector3 {
  const rKm = Math.hypot(x, y);
  if (!(rKm > 0)) return out.set(EARTH_RADIUS_UNITS, 0, 0);
  const display = warpRadiusKm(rKm);
  return out.set((x / rKm) * display, 0, (-y / rKm) * display);
}

// Maps physics (x, y, z) km into scene units with the y-up convention: ECI x maps to scene x,
// ECI z maps to scene y (up), ECI y maps to scene -z, preserving direction through the warp.
export function physicsToScene3(xKm: number, yKm: number, zKm: number, out: THREE.Vector3): THREE.Vector3 {
  const rKm = Math.hypot(xKm, yKm, zKm);
  if (!(rKm > 0)) return out.set(EARTH_RADIUS_UNITS, 0, 0);
  const display = warpRadiusKm(rKm);
  const s = display / rKm;
  return out.set(xKm * s, zKm * s, -yKm * s);
}

// Moon position on its orbit at time tS seconds, mapped through the same warp.
export function moonScenePosition(tS: number, out: THREE.Vector3): THREE.Vector3 {
  const theta = MOON_THETA0 + MOON_N * tS;
  return physicsToScene(MOON_A_KM * Math.cos(theta), MOON_A_KM * Math.sin(theta), out);
}

// Moon label distance in km, held at the orbit semi-major axis.
export function moonDistanceKm(tS: number): number { return MOON_A_KM; }

// Compressed display radius in scene units for a body of radius radiusKm. Display only,
// never used in physics. Non finite inputs fall back to the base display radius of 1.5.
export function bodyDisplayRadiusKm(radiusKm: number): number {
  if (!Number.isFinite(radiusKm)) return 1.5;
  return 1.5 + Math.log10(1 + Math.max(0, radiusKm) / 1000) * 2.5;
}

// Approximate Kepler ellipse position in the ecliptic plane, mapped through physicsToScene3.
// Solves the Kepler equation M = E - e sin E with 6 Newton iterations, then places the body at
// x = a(cos E - e), y = a sqrt(1 - e^2) sin E in km. Non positive or non finite aKm falls back to the origin.
export function heliocentricScenePosition(
  aKm: number,
  e: number,
  meanAnomalyRad: number,
  out: THREE.Vector3
): THREE.Vector3 {
  if (!Number.isFinite(aKm) || aKm <= 0) return out.set(0, 0, 0);
  let eccentricAnomaly = meanAnomalyRad;
  for (let i = 0; i < 6; i++) {
    const residual = eccentricAnomaly - e * Math.sin(eccentricAnomaly) - meanAnomalyRad;
    const derivative = 1 - e * Math.cos(eccentricAnomaly);
    eccentricAnomaly -= residual / derivative;
  }
  const xKm = aKm * (Math.cos(eccentricAnomaly) - e);
  const yKm = aKm * Math.sqrt(1 - e * e) * Math.sin(eccentricAnomaly);
  return physicsToScene3(xKm, yKm, 0, out);
}

// Scratch destination for floating origin conversion, created once at module scope and reused.
const g_originScene = new THREE.Vector3();

// Shifts the group by a scene space origin so the camera stays near the scene origin.
// The physics state stays in real km while only render transforms are shifted.
export function applyFloatingOrigin(
  group: THREE.Object3D,
  camera: THREE.Camera,
  originKm: THREE.Vector3
): void {
  physicsToScene3(originKm.x, originKm.y, originKm.z, g_originScene);
  group.position.copy(g_originScene).multiplyScalar(-1);
}
