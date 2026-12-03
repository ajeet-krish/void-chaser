import type { ObstacleRecord, HitEvent, FrameMotion } from "./types";

/**
 * Ship hull approximated by two spheres. The ship renders at scale 1.0, so
 * the visual hull is about 8.9 units long, while these collision spheres span
 * about 3.8 units. The hitbox is intentionally smaller than the visual hull
 * (a forgiving hitbox, deliberate) so near misses read as survivors. z is the
 * offset from the ship group origin, which sits at z = 0 with the nose toward
 * -Z. Revisit these values only if playtests report deaths that look like
 * clean misses or hits that look like clean misses.
 */
export const SHIP_SPHERES: readonly { z: number; radius: number }[] = [
  { z: 0.6, radius: 1.0 }, // main hull, slightly behind center
  { z: -1.4, radius: 0.8 }, // nose
];

/**
 * Reused result object. sweepFrame writes into it and returns it, so callers
 * must read the returned event synchronously, before the next sweepFrame call.
 */
const g_hit: HitEvent = { kind: "hit", obstacleId: 0, distance: 0 };

/**
 * Swept sphere collision for one frame, returning the earliest contact or
 * null.
 *
 * Two moving bodies reduce to one static problem: in the obstacle's frame the
 * ship sphere center travels rel0 + rel * t for t in [0, 1], where rel is the
 * per-frame relative displacement (ship step, obstacle step negated). Solving
 * |rel0 + rel * t| = R over the entire frame finds contact even when the
 * obstacle moves farther than the combined radius in a single frame, so
 * tunneling is impossible by construction instead of by shrinking dt.
 *
 * Zero allocation per call: one module-level HitEvent is reused. Runner state
 * is not consulted here; the caller decides what a hit means. Obstacles with
 * non-finite fields are skipped rather than crashing.
 *
 * count is the number of live records at the head of the obstacles array; the
 * caller must pass the stream's activeCount. Only indices [0, count) are
 * examined, so the fixed-capacity backing array may be longer than count.
 */
export function sweepFrame(
  obstacles: readonly ObstacleRecord[],
  m: FrameMotion,
  count: number,
): HitEvent | null {
  const n = Number.isFinite(count)
    ? Math.max(0, Math.min(count, obstacles.length))
    : 0;

  if (
    !Number.isFinite(m.shipX0) ||
    !Number.isFinite(m.shipY0) ||
    !Number.isFinite(m.shipX1) ||
    !Number.isFinite(m.shipY1) ||
    !Number.isFinite(m.dz) ||
    !Number.isFinite(m.distance0) ||
    !Number.isFinite(m.distance1)
  ) {
    return null;
  }

  const stepX = m.shipX1 - m.shipX0;
  const stepY = m.shipY1 - m.shipY0;
  const a = stepX * stepX + stepY * stepY + m.dz * m.dz;
  let bestT = Infinity;
  let bestId = -1;
  let found = false;

  for (let i = 0; i < n; i++) {
    const o = obstacles[i];
    if (!o) {
      continue;
    }
    if (
      !Number.isFinite(o.id) ||
      !Number.isFinite(o.x) ||
      !Number.isFinite(o.y) ||
      !Number.isFinite(o.z) ||
      !Number.isFinite(o.radius) ||
      o.radius < 0
    ) {
      continue;
    }

    for (const s of SHIP_SPHERES) {
      const relX = m.shipX0 - o.x;
      const relY = m.shipY0 - o.y;
      const relZ = s.z - o.z;
      const sumR = s.radius + o.radius;
      const c = relX * relX + relY * relY + relZ * relZ - sumR * sumR;

      let t: number;
      if (c <= 0) {
        // Already overlapping at frame start, so contact time is t = 0.
        t = 0;
      } else if (a === 0) {
        // No relative motion this frame, so only the overlap test applies.
        continue;
      } else {
        // Solve a t^2 + 2 b t + c = 0 for the entry time into the sphere.
        const b = relX * stepX + relY * stepY - relZ * m.dz;
        const disc = b * b - a * c;
        if (disc < 0) {
          // The straight relative path never reaches the combined radius.
          continue;
        }
        const sq = Math.sqrt(disc);
        const tEnter = (-b - sq) / a;
        const tExit = (-b + sq) / a;
        if (tExit < 0 || tEnter > 1) {
          // The contact interval lies entirely outside this frame.
          continue;
        }
        t = tEnter < 0 ? 0 : tEnter;
      }

      if (t < bestT) {
        bestT = t;
        bestId = o.id;
        found = true;
      }
    }
  }

  if (!found) {
    return null;
  }

  g_hit.obstacleId = bestId;
  g_hit.distance = m.distance0 + (m.distance1 - m.distance0) * bestT;
  return g_hit;
}

/**
 * Checks whether a hostile obstacle grazed past the ship within `margin`
 * corridor units outside the collision spheres without actually hitting.
 * Mutates `nearMissed = true` on the matched obstacle so each obstacle awards
 * at most one near-miss bonus. Zero per-frame allocation.
 */
export function detectNearMiss(
  obstacles: readonly ObstacleRecord[],
  m: FrameMotion,
  count: number,
  margin = 1.35,
): ObstacleRecord | null {
  const n = Number.isFinite(count)
    ? Math.max(0, Math.min(count, obstacles.length))
    : 0;
  if (
    !Number.isFinite(m.shipX1)
    || !Number.isFinite(m.shipY1)
    || !Number.isFinite(m.dz)
    || margin <= 0
  ) {
    return null;
  }

  for (let i = 0; i < n; i++) {
    const o = obstacles[i];
    if (!o || o.nearMissed) {
      continue;
    }
    if (o.kind !== "asteroid" && o.kind !== "satellite" && o.kind !== "debris") {
      continue;
    }
    if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.z) || !Number.isFinite(o.radius)) {
      continue;
    }
    // Only evaluate obstacles currently crossing or just passing the ship plane.
    if (o.z < -2.2 || o.z > 1.8) {
      continue;
    }
    for (const s of SHIP_SPHERES) {
      const dx = m.shipX1 - o.x;
      const dy = m.shipY1 - o.y;
      const dz = s.z - o.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const minR = s.radius + o.radius;
      const maxR = minR + margin;
      if (distSq > minR * minR && distSq <= maxR * maxR) {
        o.nearMissed = true;
        return o;
      }
    }
  }
  return null;
}

/**
 * Checks whether a crystal ("coin") falls within an extended pickup radius
 * granted by a ship's magnetic trait. Zero per-frame allocation.
 */
export function findBonusCoin(
  obstacles: readonly ObstacleRecord[],
  m: FrameMotion,
  count: number,
  extraRadius: number,
): ObstacleRecord | null {
  if (!Number.isFinite(extraRadius) || extraRadius <= 0) {
    return null;
  }
  const n = Number.isFinite(count)
    ? Math.max(0, Math.min(count, obstacles.length))
    : 0;
  for (let i = 0; i < n; i++) {
    const o = obstacles[i];
    if (!o || o.kind !== "coin") {
      continue;
    }
    if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.z) || !Number.isFinite(o.radius)) {
      continue;
    }
    if (o.z < -2.2 || o.z > 1.8) {
      continue;
    }
    for (const s of SHIP_SPHERES) {
      const dx = m.shipX1 - o.x;
      const dy = m.shipY1 - o.y;
      const dz = s.z - o.z;
      const maxR = s.radius + o.radius + extraRadius;
      if (dx * dx + dy * dy + dz * dz <= maxR * maxR) {
        return o;
      }
    }
  }
  return null;
}
