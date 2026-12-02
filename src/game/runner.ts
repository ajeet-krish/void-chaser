// Endless runner simulation for the corridor mode (Subway Surfers in space).
// This module is pure simulation: no React, no three.js, no DOM, and zero
// per-frame allocation. stepRunner mutates a single Runner in place.
//
// Two honest facts are declared on purpose. Corridor units are arcade:
// UNITS_PER_KM is the declared display conversion for distance, and the
// corridor bounds are gameplay space rather than physical kilometers. The
// forward speed ramp is intentionally saturating: speed eases toward
// SPEED_MAX with a fixed time constant, so the reaction window stays fair
// for the whole run instead of difficulty growing without bound.

import type { Runner, RunState, SteerIntent, RunnerSnapshot } from "./types";
import { scoreFor } from "./score";

/** Single source of runner tuning. The honesty panel cites UNITS_PER_KM by
 *  name, so these field names are part of the public contract. */
export const RUNNER_TUNING = {
  /** Corridor units per second when a run starts. */
  SPEED_START: 18,
  /** Corridor units per second the forward ramp saturates at. */
  SPEED_MAX: 62,
  /** Time constant in seconds of the saturating forward speed ramp. */
  SPEED_TAU_S: 40,
  /** Corridor half width in corridor units, hard clamped. */
  CORRIDOR_HALF_W: 6,
  /** Corridor half height in corridor units, hard clamped. */
  CORRIDOR_HALF_H: 4,
  /** Maximum lateral speed in corridor units per second. */
  LAT_SPEED: 20,
  /** Time constant in seconds for lateral velocity approaching target. */
  LAT_DAMP_S: 0.15,
  /** Peak bank angle in radians reached at full lateral velocity. */
  BANK_MAX_RAD: 0.7,
  /** Time constant in seconds for bank smoothing. */
  BANK_TAU_S: 0.3,
  /** Hull points. */
  HP_MAX: 3,
  /** Invulnerability seconds after a hit. */
  IFRAMES_S: 1.2,
  /** Forward speed multiplier during slow motion. */
  SLOWMO_FACTOR: 0.45,
  /** Slow-motion duration seconds. */
  SLOWMO_DURATION_S: 3.5,
  /** Largest accepted step in seconds; larger values are clamped. */
  MAX_TICK_DT_S: 0.1,
  /** Arcade conversion: one corridor unit displayed as one kilometer. */
  UNITS_PER_KM: 1,
} as const;

const STATE_READY: RunState = "ready";
const STATE_FLYING: RunState = "flying";
const STATE_CRASHED: RunState = "crashed";

/** Fresh runner in the ready state with every run value zeroed, including
 *  bestScore. A later phase loads the stored record after creation. */
export function createRunner(): Runner {
  return {
    state: STATE_READY,
    runT: 0,
    distance: 0,
    speed: 0,
    lateralX: 0,
    lateralY: 0,
    latVelX: 0,
    latVelY: 0,
    coins: 0,
    score: 0,
    bestScore: 0,
    hp: RUNNER_TUNING.HP_MAX,
    iFramesS: 0,
    slowmoRemainingS: 0,
    shield: true,
    bank: 0,
  };
}

let sharedRunner: Runner | null = null;

/** Process-wide runner instance. The scene rig and read-only consumers share
 *  this one object; there is exactly one active run at a time. Run fields are
 *  mutated only through runner.ts exports, and the scene rig owns bestScore
 *  hydration and saves. */
export function mainRunner(): Runner {
  if (sharedRunner === null) {
    sharedRunner = createRunner();
  }
  return sharedRunner;
}

/** Advances the run by dtS seconds under the discrete steer intent. Invalid
 *  dt and crashed runs return without any state change. The first valid step
 *  starts the run automatically. Mutates r in place and allocates nothing. */
export function stepRunner(r: Runner, dtS: number, intent: SteerIntent): void {
  if (r.state === STATE_CRASHED) {
    return;
  }
  if (!Number.isFinite(dtS) || dtS <= 0) {
    return;
  }

  const tuning = RUNNER_TUNING;
  const dt = Math.min(dtS, tuning.MAX_TICK_DT_S);

  if (r.state === STATE_READY) {
    r.state = STATE_FLYING;
  }

  r.runT += dt;
  r.speed = tuning.SPEED_MAX
    - (tuning.SPEED_MAX - tuning.SPEED_START) * Math.exp(-r.runT / tuning.SPEED_TAU_S);

  const latDamp = 1 - Math.exp(-dt / tuning.LAT_DAMP_S);
  r.latVelX += (intent.dx * tuning.LAT_SPEED - r.latVelX) * latDamp;
  r.latVelY += (intent.dy * tuning.LAT_SPEED - r.latVelY) * latDamp;

  const nextX = r.lateralX + r.latVelX * dt;
  r.lateralX = Math.max(
    -tuning.CORRIDOR_HALF_W,
    Math.min(tuning.CORRIDOR_HALF_W, nextX),
  );
  const nextY = r.lateralY + r.latVelY * dt;
  r.lateralY = Math.max(
    -tuning.CORRIDOR_HALF_H,
    Math.min(tuning.CORRIDOR_HALF_H, nextY),
  );

  r.iFramesS = Math.max(0, r.iFramesS - dt);
  r.slowmoRemainingS = Math.max(0, r.slowmoRemainingS - dt);
  const forwardFactor = r.slowmoRemainingS > 0 ? tuning.SLOWMO_FACTOR : 1;
  r.distance += r.speed * forwardFactor * dt;

  // Positive latVelX moves right, so positive bank rolls right about the
  // forward -Z axis; the scene rig applies it as euler z = -bank.
  const bankTarget = (r.latVelX / tuning.LAT_SPEED) * tuning.BANK_MAX_RAD;
  const bankDamp = 1 - Math.exp(-dt / tuning.BANK_TAU_S);
  r.bank += (bankTarget - r.bank) * bankDamp;

  r.score = scoreFor(r.distance, r.coins);

  if (!runIsFinite(r)) {
    restart(r);
  }
}

/** Marks the run crashed. Already crashed runs stay crashed. */
export function crash(r: Runner): void {
  r.state = STATE_CRASHED;
}

/** Resets the current run to the ready state with zeroed run values and
 *  preserves bestScore. */
export function restart(r: Runner): void {
  r.state = STATE_READY;
  r.runT = 0;
  r.distance = 0;
  r.speed = 0;
  r.lateralX = 0;
  r.lateralY = 0;
  r.latVelX = 0;
  r.latVelY = 0;
  r.coins = 0;
  r.score = 0;
  r.hp = RUNNER_TUNING.HP_MAX;
  r.iFramesS = 0;
  r.slowmoRemainingS = 0;
  r.shield = true;
  r.bank = 0;
}

/** Credits one collected coin. Only a live run collects; the score field is
 *  recomputed on the next step from distance and coins. */
export function collectCoin(r: Runner): void {
  if (r.state !== "flying") {
    return;
  }
  r.coins += 1;
  r.score = scoreFor(r.distance, r.coins);
}

/** Credits a collected shield ring. Only a live run collects. */
export function collectShield(r: Runner): void {
  if (r.state !== "flying") {
    return;
  }
  r.shield = true;
}

/** Consumes a held shield against one hostile hit. Returns true when the
 *  hit was absorbed instead of ending the run. */
export function absorbHit(r: Runner): boolean {
  if (r.shield) {
    r.shield = false;
    return true;
  }
  return false;
}

/** Refills slow motion. Only a live run collects. */
export function applySlowmo(r: Runner): void {
  if (r.state !== "flying") {
    return;
  }
  r.slowmoRemainingS = RUNNER_TUNING.SLOWMO_DURATION_S;
}

/** Restores one hull point when damaged. Returns false when already full,
 *  so the caller can leave the pickup uncollected. */
export function collectRepair(r: Runner): boolean {
  if (r.state !== "flying" || r.hp >= RUNNER_TUNING.HP_MAX) {
    return false;
  }
  r.hp += 1;
  return true;
}

/** Applies one hostile hit: i-frames absorb it, otherwise one hull point is
 *  lost and fresh i-frames start. Returns how the hit resolved. */
export function applyHit(r: Runner): "iframe" | "damaged" | "dead" {
  if (r.iFramesS > 0) {
    return "iframe";
  }
  r.hp = Math.max(0, r.hp - 1);
  r.iFramesS = RUNNER_TUNING.IFRAMES_S;
  return r.hp <= 0 ? "dead" : "damaged";
}

/** Plain object copy for the React store. Allocation happens here only, and
 *  callers invoke it at throttled intervals. */
export function snapshotOf(r: Runner): RunnerSnapshot {
  return {
    state: r.state,
    distance: r.distance,
    speed: r.speed,
    lateralX: r.lateralX,
    lateralY: r.lateralY,
    coins: r.coins,
    score: r.score,
    bestScore: r.bestScore,
    hp: r.hp,
    iFramesS: r.iFramesS,
    slowmoRemainingS: r.slowmoRemainingS,
    shield: r.shield,
    bank: r.bank,
  };
}

/** True when every simulated number is finite, so a corrupt value is reset
 *  instead of reaching the store or the scene. */
function runIsFinite(r: Runner): boolean {
  return (
    Number.isFinite(r.runT)
    && Number.isFinite(r.distance)
    && Number.isFinite(r.speed)
    && Number.isFinite(r.lateralX)
    && Number.isFinite(r.lateralY)
    && Number.isFinite(r.latVelX)
    && Number.isFinite(r.latVelY)
    && Number.isFinite(r.coins)
    && Number.isFinite(r.score)
    && Number.isFinite(r.hp)
    && Number.isFinite(r.iFramesS)
    && Number.isFinite(r.slowmoRemainingS)
    && Number.isFinite(r.bank)
  );
}
