// Deterministic, pooled obstacle stream for the endless runner (Phase 5.2).
// Pure TypeScript: no React, no three.js, no DOM. Rows are generated ahead of
// the ship from a fixed pool with a free list, so the per-frame path never
// allocates. Every random draw flows through the stream's own mulberry32
// state, so the same seed plus the same generation inputs yield the same
// records: distance script and hull state, since repair rolls are skipped at full hull.

import type { Runner, ObstacleRecord, ObstacleKind, HostileKind, StreamState } from "./types";
import { RUNNER_TUNING } from "./runner";

/** Single source of stream tuning. Field names are part of the public
 *  contract: tests cite them by name. */
export const STREAM_TUNING: {
  readonly HORIZON: number;
  readonly DESPAWN_BEHIND: number;
  readonly POOL_CAPACITY: number;
  COL_X: readonly number[];
  readonly ROW_INTERVAL_S: number;
  readonly GAP_MIN: number;
  readonly GAP_MAX: number;
  readonly BREATHER_CHANCE: number;
  readonly FIRST_HAZARD_DISTANCE: number;
  readonly DIFFICULTY_SPAN: number;
  readonly TWO_BLOCK_MIN_D: number;
  readonly SHIP_SEED_DEFAULT: number;
  readonly MAX_ROWS_PER_CALL: number;
  /** Fraction of eligible hostile rows dressed with a coin line. */
  readonly COIN_DRESS_CHANCE: number;
  /** Rows between shield rings. */
  readonly SHIELD_COOLDOWN_ROWS: number;
  /** Chance per eligible breather row. */
  readonly SHIELD_PLACEMENT_CHANCE: number;
  /** Rows between repair cells. */
  readonly REPAIR_COOLDOWN_ROWS: number;
  /** Chance per eligible damaged-run breather row. */
  readonly REPAIR_PLACEMENT_CHANCE: number;
} = {
  HORIZON: 150,
  DESPAWN_BEHIND: 12,
  POOL_CAPACITY: 64,
  COL_X: [-4, 0, 4],
  ROW_INTERVAL_S: 0.6,
  GAP_MIN: 15,
  // Defensive ceiling above the largest gap the 0.6 second interval can produce at any legal speed.
  GAP_MAX: 55,
  BREATHER_CHANCE: 0.12,
  FIRST_HAZARD_DISTANCE: 40,
  DIFFICULTY_SPAN: 5000,
  TWO_BLOCK_MIN_D: 0.06,
  SHIP_SEED_DEFAULT: 1,
  // Defense in depth against float saturation at unreachable distances.
  MAX_ROWS_PER_CALL: 32,
  COIN_DRESS_CHANCE: 0.45,
  SHIELD_COOLDOWN_ROWS: 12,
  SHIELD_PLACEMENT_CHANCE: 0.25,
  REPAIR_COOLDOWN_ROWS: 10,
  REPAIR_PLACEMENT_CHANCE: 0.25,
};

const KIND_POOL: readonly ObstacleKind[] = ["asteroid", "satellite", "debris"];
const TWO_PI = Math.PI * 2;
const OBSTACLE_Y_MIN = -3;
const OBSTACLE_Y_SPAN = 6;
const OBSTACLE_RADIUS_MIN = 1.3;
const OBSTACLE_RADIUS_SPAN = 0.6;
const OBSTACLE_SPIN_MIN = 0.3;
const OBSTACLE_SPIN_SPAN = 0.9;
const TWO_BLOCK_P_BASE = 0.35;
const TWO_BLOCK_P_SPAN = 0.4;
const SPEED_FLOOR = 1;
const NEWTON_ITERATIONS = 4;
const PICKUP_RADIUS = 1.1;
const COIN_LEAD_FIRST = 12;
const COIN_LEAD_STEP = 4;
const COIN_COUNT = 3;
const SLOWMO_COOLDOWN_ROWS = 8;
const SLOWMO_PLACEMENT_CHANCE = 0.35;

let streamSingleton: StreamState | null = null;

/** mulberry32 step returning a float in [0, 1). Deterministic: no wall
 *  clock, no Math.random. */
function nextRandom(s: StreamState): number {
  s.rngState = (s.rngState + 0x6d2b79f5) | 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Speed the runner will have when it reaches path distance targetP.
 *  Inverts the analytic profile
 *  dist(t) = vmax*t - (vmax - v0)*tau*(1 - exp(-t/tau))
 *  with four Newton steps on the remaining time, seeded by the current
 *  speed. Slow-mo is deliberately NOT predicted: rows keep the unmodified
 *  profile spacing, so a live powerup shifts the real reaction window away
 *  from that prediction. Non-finite results fall back to the runner's
 *  current speed. */
function arrivalSpeedAt(r: Runner, targetP: number): number {
  const vmax = RUNNER_TUNING.SPEED_MAX;
  const v0 = RUNNER_TUNING.SPEED_START;
  const tau = RUNNER_TUNING.SPEED_TAU_S;
  let tStar = (targetP - r.distance) / Math.max(r.speed, SPEED_FLOOR);
  for (let i = 0; i < NEWTON_ITERATIONS; i++) {
    const t = r.runT + tStar;
    const decay = Math.exp(-t / tau);
    const predicted = vmax * t - (vmax - v0) * tau * (1 - decay);
    const velocity = vmax - (vmax - v0) * decay;
    if (!Number.isFinite(predicted) || !Number.isFinite(velocity) || !(velocity > 0)) {
      break;
    }
    tStar -= (predicted - targetP) / velocity;
  }
  const vArrival = vmax - (vmax - v0) * Math.exp(-(r.runT + tStar) / tau);
  if (!Number.isFinite(vArrival)) {
    return r.speed;
  }
  return vArrival;
}

/** Row spacing for a row at path distance targetP: the arrival speed times
 *  the target reaction window, clamped so spacing never compresses below
 *  GAP_MIN or stretches past GAP_MAX. */
function rowGapAt(r: Runner, targetP: number): number {
  const gap = arrivalSpeedAt(r, targetP) * STREAM_TUNING.ROW_INTERVAL_S;
  if (!Number.isFinite(gap)) {
    return STREAM_TUNING.GAP_MIN;
  }
  return Math.min(Math.max(gap, STREAM_TUNING.GAP_MIN), STREAM_TUNING.GAP_MAX);
}

/** Fill one obstacle record from the free list head and mark it live. If the
 *  free list is empty the caller has already skipped the row, so the
 *  undefined guard is defensive only. */
function spawnFromFreeList(
  s: StreamState,
  r: Runner,
  rowDistance: number,
  column: number
): void {
  const rec = s.free.pop();
  if (rec === undefined) {
    return;
  }
  rec.id = s.idCounter++;
  rec.kind = KIND_POOL[Math.floor(nextRandom(s) * KIND_POOL.length)];
  rec.x = STREAM_TUNING.COL_X[column];
  rec.y = OBSTACLE_Y_MIN + nextRandom(s) * OBSTACLE_Y_SPAN;
  rec.radius = OBSTACLE_RADIUS_MIN + nextRandom(s) * OBSTACLE_RADIUS_SPAN;
  rec.yaw = nextRandom(s) * TWO_PI;
  const spinMagnitude = OBSTACLE_SPIN_MIN + nextRandom(s) * OBSTACLE_SPIN_SPAN;
  rec.spin = nextRandom(s) < 0.5 ? -spinMagnitude : spinMagnitude;
  rec.spawnDistance = rowDistance;
  rec.z = r.distance - rowDistance;
  rec.nearMissed = false;
  s.active[s.activeCount] = rec;
  s.activeCount++;
}

/** Fill one pickup record from the free list head: fixed radius, zero spin,
 *  yaw from the stream rng. Returns false when the pool is dry. */
function spawnPickupFromFreeList(
  s: StreamState,
  r: Runner,
  pathDistance: number,
  kind: ObstacleKind,
  x: number,
  y: number
): boolean {
  const rec = s.free.pop();
  if (rec === undefined) {
    return false;
  }
  rec.id = s.idCounter++;
  rec.kind = kind;
  rec.x = x;
  rec.y = y;
  rec.radius = PICKUP_RADIUS;
  rec.yaw = nextRandom(s) * TWO_PI;
  rec.spin = 0;
  rec.spawnDistance = pathDistance;
  rec.z = r.distance - pathDistance;
  rec.nearMissed = false;
  s.active[s.activeCount] = rec;
  s.activeCount++;
  return true;
}

/** Generate every row whose path distance falls inside the horizon. Rows
 *  are spaced by arrival-speed prediction so the reaction window stays near
 *  ROW_INTERVAL_S even as the ship speeds up. */
function generateRows(s: StreamState, r: Runner): void {
  const horizonEnd = r.distance + STREAM_TUNING.HORIZON;
  let rowsThisCall = 0;
  while (s.nextRowDistance < horizonEnd) {
    rowsThisCall += 1;
    if (rowsThisCall >= STREAM_TUNING.MAX_ROWS_PER_CALL) {
      break;
    }
    const rowDistance = s.nextRowDistance;
    s.rowsSinceSlowmo += 1;
    s.rowsSinceShield += 1;
    s.rowsSinceRepair += 1;
    const gap = rowGapAt(r, rowDistance);
    const isFirstHazardRow = rowDistance <= STREAM_TUNING.FIRST_HAZARD_DISTANCE;
    const breathRoll = nextRandom(s);
    const isBreather =
      !isFirstHazardRow && breathRoll < STREAM_TUNING.BREATHER_CHANCE;
    s.nextRowDistance = rowDistance + gap;
    if (isBreather) {
      s.previousRowBlockedTwo = false;
      let pickupPlaced = false;
      if (
        s.rowsSinceSlowmo >= SLOWMO_COOLDOWN_ROWS &&
        nextRandom(s) < SLOWMO_PLACEMENT_CHANCE
      ) {
        pickupPlaced = spawnPickupFromFreeList(s, r, rowDistance, "slowmo", 0, 0);
        if (pickupPlaced) {
          s.rowsSinceSlowmo = 0;
        }
      }
      if (
        !pickupPlaced &&
        s.rowsSinceShield >= STREAM_TUNING.SHIELD_COOLDOWN_ROWS &&
        nextRandom(s) < STREAM_TUNING.SHIELD_PLACEMENT_CHANCE
      ) {
        const placed = spawnPickupFromFreeList(s, r, rowDistance, "shield", 0, 0);
        if (placed) {
          pickupPlaced = true;
          s.rowsSinceShield = 0;
        }
      }
      if (
        !pickupPlaced &&
        s.rowsSinceRepair >= STREAM_TUNING.REPAIR_COOLDOWN_ROWS &&
        r.hp < RUNNER_TUNING.HP_MAX &&
        nextRandom(s) < STREAM_TUNING.REPAIR_PLACEMENT_CHANCE
      ) {
        const placed = spawnPickupFromFreeList(s, r, rowDistance, "repair", 0, 0);
        if (placed) {
          pickupPlaced = true;
          s.rowsSinceRepair = 0;
        }
      }
      continue;
    }
    const difficulty = Math.min(
      Math.max(r.distance / STREAM_TUNING.DIFFICULTY_SPAN, 0),
      1
    );
    let blockedCount = 1;
    if (
      difficulty >= STREAM_TUNING.TWO_BLOCK_MIN_D &&
      nextRandom(s) < TWO_BLOCK_P_BASE + difficulty * TWO_BLOCK_P_SPAN &&
      !s.previousRowBlockedTwo
    ) {
      blockedCount = 2;
    }
    s.previousRowBlockedTwo = blockedCount === 2;
    if (s.free.length < blockedCount) {
      continue;
    }
    const columnCount = STREAM_TUNING.COL_X.length;
    const freeColumn = Math.floor(nextRandom(s) * columnCount);
    if (blockedCount === 1) {
      const side = Math.floor(nextRandom(s) * 2);
      spawnFromFreeList(s, r, rowDistance, (freeColumn + 1 + side) % columnCount);
    } else {
      spawnFromFreeList(s, r, rowDistance, (freeColumn + 1) % columnCount);
      spawnFromFreeList(s, r, rowDistance, (freeColumn + 2) % columnCount);
    }
    if (
      rowDistance >= STREAM_TUNING.FIRST_HAZARD_DISTANCE + COIN_LEAD_FIRST &&
      nextRandom(s) < STREAM_TUNING.COIN_DRESS_CHANCE
    ) {
      // Coins mark the validated free column so the safe route is signposted.
      const coinX = STREAM_TUNING.COL_X[freeColumn];
      for (let i = 0; i < COIN_COUNT; i++) {
        const pathDistance = rowDistance - COIN_LEAD_FIRST + i * COIN_LEAD_STEP;
        const placed = spawnPickupFromFreeList(s, r, pathDistance, "coin", coinX, 0);
        if (!placed) {
          break;
        }
      }
    }
  }
}

function createRecord(): ObstacleRecord {
  return {
    id: 0,
    kind: "asteroid",
    x: 0,
    y: 0,
    z: 0,
    radius: 1,
    yaw: 0,
    spin: 0,
    spawnDistance: 0,
    nearMissed: false,
  };
}

/** Singleton stream shared by the scene rig and tests. The first call
 *  builds the pool and applies the default seed. */
export function getStream(): StreamState {
  if (streamSingleton === null) {
    const pool: ObstacleRecord[] = new Array<ObstacleRecord>(
      STREAM_TUNING.POOL_CAPACITY
    );
    for (let i = 0; i < pool.length; i++) {
      pool[i] = createRecord();
    }
    streamSingleton = {
      seed: STREAM_TUNING.SHIP_SEED_DEFAULT,
      rngState: STREAM_TUNING.SHIP_SEED_DEFAULT >>> 0,
      nextRowDistance: STREAM_TUNING.FIRST_HAZARD_DISTANCE,
      lastDistance: 0,
      activeCount: 0,
      idCounter: 1,
      pool,
      active: new Array<ObstacleRecord>(STREAM_TUNING.POOL_CAPACITY),
      free: pool.slice(),
      previousRowBlockedTwo: false,
      rowsSinceSlowmo: 0,
      rowsSinceRepair: 0,
      rowsSinceShield: 0,
    };
  }
  return streamSingleton;
}

/** Reseed and clear the stream: rngState becomes seed >>> 0 (default
 *  SHIP_SEED_DEFAULT), the horizon restarts at FIRST_HAZARD_DISTANCE, ids
 *  restart at 1, every pool record returns to the free list, the
 *  previous-row two-block flag clears, and rowsSinceSlowmo,
 *  rowsSinceRepair and rowsSinceShield restart at 0. */
export function resetStream(seed?: number): void {
  const s = getStream();
  const useSeed = seed === undefined ? STREAM_TUNING.SHIP_SEED_DEFAULT : seed;
  s.seed = useSeed;
  s.rngState = useSeed >>> 0;
  s.nextRowDistance = STREAM_TUNING.FIRST_HAZARD_DISTANCE;
  s.lastDistance = 0;
  s.idCounter = 1;
  s.activeCount = 0;
  s.free.length = 0;
  for (let i = 0; i < s.pool.length; i++) {
    s.free.push(s.pool[i]);
  }
  s.previousRowBlockedTwo = false;
  s.rowsSinceSlowmo = 0;
  s.rowsSinceRepair = 0;
  s.rowsSinceShield = 0;
}

/** Advance the stream one frame. Order matters: obstacles move and despawn
 *  first, then new rows fill the horizon using the updated distance. When
 *  r.distance is not finite nothing runs; when it has not grown no obstacle
 *  moves. Generation is skipped while the run is not flying (ready or
 *  crashed), and lastDistance tracks r.distance whenever advance runs.
 *  Allocates nothing. */
export function advanceStream(s: StreamState, r: Runner): void {
  if (!Number.isFinite(r.distance)) {
    return;
  }
  if (r.distance > s.lastDistance) {
    const dz = r.distance - s.lastDistance;
    let i = 0;
    while (i < s.activeCount) {
      const rec = s.active[i];
      rec.z += dz;
      if (rec.z > STREAM_TUNING.DESPAWN_BEHIND) {
        const lastIndex = s.activeCount - 1;
        s.active[i] = s.active[lastIndex];
        s.active[lastIndex] = rec;
        s.activeCount = lastIndex;
        s.free.push(rec);
      } else {
        i++;
      }
    }
  }
  if (r.state === "flying") {
    generateRows(s, r);
  }
  s.lastDistance = r.distance;
}

/** Live obstacle array. Only entries in [0, activeCount) are valid; slots
 *  beyond hold stale references. Callers must not mutate it: the stream
 *  owns every record. */
export function activeObstacles(s: StreamState): readonly ObstacleRecord[] {
  return s.active;
}

/** True for kinds that end the run on contact. */
export function isHostile(kind: ObstacleKind): kind is HostileKind {
  return kind === "asteroid" || kind === "satellite" || kind === "debris";
}

/** Live record by id, or null. Scans only the [0, activeCount) prefix. */
export function findById(s: StreamState, id: number): ObstacleRecord | null {
  const n = Number.isFinite(s.activeCount)
    ? Math.min(s.activeCount, s.active.length)
    : 0;
  for (let i = 0; i < n; i++) {
    const o = s.active[i];
    if (!o) continue;
    if (o.id === id) {
      return o;
    }
  }
  return null;
}

/** Swap-remove a live record back to the free list. Returns true when found. */
export function removeRecord(s: StreamState, id: number): boolean {
  const n = Number.isFinite(s.activeCount)
    ? Math.min(s.activeCount, s.active.length)
    : 0;
  for (let i = 0; i < n; i++) {
    const o = s.active[i];
    if (!o) continue;
    if (o.id === id) {
      const lastIndex = s.activeCount - 1;
      s.active[i] = s.active[lastIndex];
      s.active[lastIndex] = o;
      s.activeCount = lastIndex;
      s.free.push(o);
      return true;
    }
  }
  return false;
}
