import { describe, expect, it } from "vitest";
import { createRunner, collectCoin, recordNearMiss, stepRunner } from "./runner";
import { detectNearMiss, findBonusCoin } from "./collision";
import { evaluateBounties, bountiesSnapshot, rotateBounties } from "./bounties";
import { generateTacticalDebrief } from "./debrief";
import { addEntry } from "./leaderboard";
import type { FrameMotion, ObstacleRecord } from "./types";

function makeObstacle(overrides: Partial<ObstacleRecord> = {}): ObstacleRecord {
  return {
    id: 1,
    kind: "asteroid",
    x: 0,
    y: 0,
    z: 0,
    radius: 1.3,
    yaw: 0,
    spin: 0,
    spawnDistance: 50,
    nearMissed: false,
    ...overrides,
  };
}

const ZERO_MOTION: FrameMotion = {
  shipX0: 0,
  shipY0: 0,
  shipX1: 0,
  shipY1: 0,
  dz: 1,
  distance0: 49,
  distance1: 50,
};

describe("crystal combos and near-miss bonuses", () => {
  it("scales crystal combo multiplier from 1x to 4x and decays after window", () => {
    const r = createRunner();
    stepRunner(r, 0.016, { dx: 0, dy: 0 });
    for (let i = 0; i < 9; i++) {
      collectCoin(r, 0);
    }
    expect(r.combo).toBe(9);
    expect(r.comboMultiplier).toBe(4);
    expect(r.bonusScore).toBeGreaterThan(0);

    // Advance past COMBO_WINDOW_S (2.5s) in valid clamped steps.
    for (let i = 0; i < 30; i++) {
      stepRunner(r, 0.1, { dx: 0, dy: 0 });
    }
    expect(r.combo).toBe(0);
    expect(r.comboMultiplier).toBe(1);
  });

  it("detects near misses once per hostile obstacle and skips pickups", () => {
    const hostile = makeObstacle({ id: 10, kind: "satellite", x: 3.0, y: 0, z: 0.4, radius: 1.3 });
    const coin = makeObstacle({ id: 11, kind: "coin", x: 2.8, y: 0, z: 0.4, radius: 1.1 });

    expect(detectNearMiss([coin], ZERO_MOTION, 1)).toBeNull();
    const first = detectNearMiss([hostile], ZERO_MOTION, 1);
    expect(first?.id).toBe(10);
    // Second pass on the same obstacle does not re-trigger.
    expect(detectNearMiss([hostile], ZERO_MOTION, 1)).toBeNull();
  });

  it("applies nearMissMult in recordNearMiss and findBonusCoin for magnet trait", () => {
    const r = createRunner();
    stepRunner(r, 0.016, { dx: 0, dy: 0 });
    const pts = recordNearMiss(r, 1.2);
    expect(pts).toBe(30);
    expect(r.nearMissCount).toBe(1);
    expect(r.bonusScore).toBe(30);

    const coin = makeObstacle({ id: 20, kind: "coin", x: 2.5, y: 0, z: 0.5, radius: 1.1 });
    expect(findBonusCoin([coin], ZERO_MOTION, 1, 0)).toBeNull();
    expect(findBonusCoin([coin], ZERO_MOTION, 1, 0.65)?.id).toBe(20);
  });
});

describe("bounties, tactical debrief, and retro arcade leaderboard", () => {
  it("tracks and completes live bounties during flight", () => {
    rotateBounties();
    const r = createRunner();
    stepRunner(r, 0.016, { dx: 0, dy: 0 });
    r.coins = 30;
    r.distance = 3500;
    r.nearMissCount = 5;
    r.combo = 8;

    const completed = evaluateBounties(r, 2);
    expect(completed.length).toBeGreaterThan(0);
    expect(bountiesSnapshot().some((b) => b.completed)).toBe(true);
  });

  it("generates a graded tactical debrief from RunStats", () => {
    const debrief = generateTacticalDebrief({
      distance: 1450,
      coins: 22,
      galaxyIndex: 1,
      timeS: 42.5,
      topSpeed: 48,
      hostileKindsSeen: ["asteroid", "satellite"],
      shieldsUsed: 1,
      shieldRemaining: false,
      endedAt: new Date().toISOString(),
      shipId: "frog",
      shipName: "Finn the Frog",
      maxCombo: 6,
      nearMisses: 3,
      bonusScore: 180,
      hitsTaken: 3,
      slowmoUsed: 1,
      bountiesCompleted: 1,
      causeOfCrash: "satellite",
    });
    expect(["S", "A", "B", "C"]).toContain(debrief.grade);
    expect(debrief.insights.length).toBeGreaterThanOrEqual(2);
    expect(debrief.headline).toContain("Finn the Frog");
  });

  it("keeps multiple qualifying runs with the same pilot name in Top 10", () => {
    const first = addEntry("ACE", 1500);
    const second = addEntry("ACE", 1200);
    expect(first?.rank).toBeDefined();
    expect(second?.rank).toBeDefined();
    const aceRows = (second?.board ?? []).filter((e) => e.name === "ACE");
    expect(aceRows.length).toBeGreaterThanOrEqual(2);
  });
});
