// Per-run stats feed the Console report and the Santai deep link; nothing leaves the browser.
import type { RunStats, ObstacleRecord, StageConfig } from "./types";
import { isHostile } from "./stream";
import { STAGE_CATALOG } from "./stages";
import { scoreFor } from "./score";
import { mainRunner } from "./runner";

/** Forward window around the ship counted as in view for hazard sampling. */
const HOSTILE_REACH_Z = 120;

/** Lateral window counted as on screen-ish for hazard sampling. */
const HOSTILE_REACH_X = 20;

/** Three hostile kinds exist, so the Set can never grow past this. */
const HOSTILE_KIND_LIMIT = 3;

const FALLBACK_GALAXY_NAME = "Violet Drift";

let active = false;
let timeS = 0;
let topSpeed = 0;
let shieldsUsed = 0;
const kindsSeen = new Set<string>();
let last: RunStats | null = null;

/** Non-finite input clamps to 0 so reports never carry NaN. */
function safeNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function galaxyNameFor(index: number): string {
  if (!Number.isFinite(index)) {
    return FALLBACK_GALAXY_NAME;
  }
  const clamped = Math.min(Math.max(Math.trunc(index), 0), STAGE_CATALOG.length - 1);
  const stage: StageConfig | undefined = STAGE_CATALOG[clamped];
  return stage !== undefined ? stage.name : FALLBACK_GALAXY_NAME;
}

/** Starts a fresh run, clearing the accumulator state left by any prior run. */
export function beginRun(): void {
  active = true;
  timeS = 0;
  topSpeed = 0;
  shieldsUsed = 0;
  kindsSeen.clear();
}

/**
 * Advances the run clock by dtS, records the runner's current forward speed
 * as the run's top speed, and records every hostile kind within reach
 * of the ship. count is the live prefix length of obstacles (the stream's
 * activeCount); slots beyond it hold stale records from previous rows and are
 * never examined. Ignored while no run is active or when dtS is not a
 * positive finite step.
 */
export function sampleRun(dtS: number, obstacles: readonly ObstacleRecord[], count: number): void {
  if (!active || !Number.isFinite(dtS) || dtS <= 0) {
    return;
  }
  timeS += dtS;
  const speed = mainRunner().speed;
  if (Number.isFinite(speed)) {
    topSpeed = Math.max(topSpeed, speed);
  }
  if (kindsSeen.size >= HOSTILE_KIND_LIMIT) {
    return;
  }
  const n = Number.isFinite(count) ? Math.min(Math.max(count, 0), obstacles.length) : 0;
  for (let i = 0; i < n; i++) {
    const obstacle: ObstacleRecord | undefined = obstacles[i];
    if (obstacle === undefined || !isHostile(obstacle.kind)) {
      continue;
    }
    if (Math.abs(obstacle.z) > HOSTILE_REACH_Z || Math.abs(obstacle.x) > HOSTILE_REACH_X) {
      continue;
    }
    kindsSeen.add(obstacle.kind);
    if (kindsSeen.size >= HOSTILE_KIND_LIMIT) {
      break;
    }
  }
}

/** Counts one shield charge spent absorbing a hostile hit. */
export function noteShieldAbsorb(): void {
  if (active) {
    shieldsUsed += 1;
  }
}

/**
 * Closes the active run and builds its report. Returns null when no run is
 * active, so a second call is a no-op. Non-finite fields clamp to 0 rather
 * than emitting NaN.
 */
export function endRun(
  galaxyIndex: number,
  coins: number,
  distance: number,
  shieldRemaining: boolean
): RunStats | null {
  if (!active) {
    return null;
  }
  active = false;
  const report: RunStats = {
    distance: safeNumber(distance),
    coins: safeNumber(coins),
    galaxyIndex: safeNumber(galaxyIndex),
    timeS: safeNumber(timeS),
    topSpeed: safeNumber(topSpeed),
    hostileKindsSeen: [...kindsSeen].sort(),
    shieldsUsed,
    shieldRemaining,
    endedAt: new Date().toISOString(),
  };
  last = report;
  return report;
}

/** The most recent completed run's report, or null before the first run. */
export function lastRun(): RunStats | null {
  return last;
}

/** Plain-text multi-line report for the Console view and copied summary. */
export function formatRunReport(stats: RunStats): string {
  const distance = Math.floor(safeNumber(stats.distance));
  const coins = Math.floor(safeNumber(stats.coins));
  const usedCharges = safeNumber(stats.shieldsUsed);
  const coinPoints = coins * 10;
  const score = scoreFor(distance, coins);
  const hazards = stats.hostileKindsSeen.length > 0 ? stats.hostileKindsSeen.join(", ") : "none";
  const chargeWord = usedCharges === 1 ? "charge" : "charges";
  const shieldState = stats.shieldRemaining ? "held at end" : "spent";
  return [
    "Void Chaser run report",
    `Distance: ${distance}`,
    `Crystals: ${coins}`,
    `Score: ${distance} + ${coinPoints} = ${score}`,
    `Galaxy reached: ${galaxyNameFor(stats.galaxyIndex)}`,
    `Time: ${safeNumber(stats.timeS).toFixed(1)} s`,
    `Top speed: ${Math.round(safeNumber(stats.topSpeed))}`,
    `Hazards seen: ${hazards}`,
    `Shield: ${usedCharges} ${chargeWord} used, ${shieldState}`,
    `Ended: ${stats.endedAt}`,
  ].join("\n");
}
