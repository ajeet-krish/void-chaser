// Phase 5.7 C: tests for the run-stats system (src/game/run-stats.ts).
//
// run-stats.ts keeps module-level singleton state (active, timeS, topSpeed,
// shieldsUsed, kindsSeen, last), so every test starts from a pristine instance via
// freshRun() (vi.resetModules + dynamic imports of run-stats.ts and stages.ts),
// the same isolation pattern stages.test.ts and score.test.ts use. Importing
// stages.ts alongside gives the test the same STAGE_CATALOG instance
// run-stats sees, so galaxy-name assertions compare against production data.
//
// Obstacles are plain object literals built by obstacle(); formatRunReport
// tests build RunStats literals directly with stats() so report text can be
// checked without driving a whole run. Production call sites: EndlessRig.tsx
// calls beginRun on launch, sampleRun every accumulated 0.25 s with
// (sampleAccum, active, activeCount), noteShieldAbsorb when a shield absorbs a
// hit, and endRun on crash; VoidChaserApp.tsx reads lastRun + formatRunReport
// for the Console view and the clipboard copy.
import { describe, expect, it, vi } from "vitest";

import type { ObstacleKind, ObstacleRecord, RunStats } from "./types";

type RunStatsModule = typeof import("./run-stats");
type StagesModule = typeof import("./stages");

/** Fresh run-stats world: both modules re-evaluated so the run singleton
 *  (active/timeS/topSpeed/shieldsUsed/kindsSeen/last) and the stage catalog
 *  start pristine. */
async function freshRun(): Promise<{ rs: RunStatsModule; stages: StagesModule }> {
  vi.resetModules();
  const rs = await import("./run-stats");
  const stages = await import("./stages");
  return { rs, stages };
}

/** One pooled obstacle record; only kind, x and z matter for run-stats. */
function obstacle(kind: ObstacleKind, over: Partial<ObstacleRecord> = {}): ObstacleRecord {
  return {
    id: 0,
    kind,
    x: 0,
    y: 0,
    z: -60,
    radius: 1,
    yaw: 0,
    spin: 0,
    spawnDistance: 0,
    ...over,
  };
}

/** endRun narrowed to non-null, for use while a run is known to be active. */
function mustEnd(
  rs: RunStatsModule,
  galaxyIndex = 0,
  coins = 0,
  distance = 100,
  shieldRemaining = true
): RunStats {
  const report = rs.endRun(galaxyIndex, coins, distance, shieldRemaining);
  if (report === null) {
    throw new Error("endRun returned null while a run was active");
  }
  return report;
}

/** RunStats literal with the defaults used by the formatRunReport tests. */
function stats(over: Partial<RunStats> = {}): RunStats {
  return {
    distance: 3421,
    coins: 27,
    galaxyIndex: 0,
    timeS: 12.34,
    topSpeed: 0,
    hostileKindsSeen: [],
    shieldsUsed: 0,
    shieldRemaining: true,
    endedAt: "2026-12-01T12:00:00.000Z",
    ...over,
  };
}

// ---------------------------------------------------------------------------
// 1. Lifecycle: beginRun / sampleRun / endRun / lastRun
// ---------------------------------------------------------------------------
describe("run lifecycle", () => {
  it("lastRun() is null before any run has completed", async () => {
    const { rs } = await freshRun();
    expect(rs.lastRun()).toBeNull();
  });

  it("beginRun + sampleRun accumulate timeS and endRun returns the exact report fields", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(0.5, [obstacle("satellite")], 1);
    rs.sampleRun(0.5, [obstacle("debris"), obstacle("asteroid")], 2);
    const report = mustEnd(rs, 2, 30, 4500.7, false);
    expect(report).toEqual({
      distance: 4500.7,
      coins: 30,
      galaxyIndex: 2,
      timeS: 1,
      topSpeed: 0,
      hostileKindsSeen: ["asteroid", "debris", "satellite"],
      shieldsUsed: 0,
      shieldRemaining: false,
      endedAt: expect.any(String),
      shipId: "frog",
      shipName: "Finn the Frog",
      maxCombo: 0,
      nearMisses: 0,
      bonusScore: 0,
      hitsTaken: 0,
      slowmoUsed: 0,
      bountiesCompleted: 0,
      causeOfCrash: null,
    });
    expect(report.endedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Date.parse(report.endedAt)).not.toBeNaN();
    expect(Object.keys(report).sort()).toEqual([
      "bonusScore",
      "bountiesCompleted",
      "causeOfCrash",
      "coins",
      "distance",
      "endedAt",
      "galaxyIndex",
      "hitsTaken",
      "hostileKindsSeen",
      "maxCombo",
      "nearMisses",
      "shieldRemaining",
      "shieldsUsed",
      "shipId",
      "shipName",
      "slowmoUsed",
      "timeS",
      "topSpeed",
    ]);
  });

  it("a second endRun returns null (idempotent) and lastRun keeps the first report", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    const first = mustEnd(rs, 0, 5, 100, true);
    const second = rs.endRun(0, 5, 100, true);
    expect(second).toBeNull();
    expect(rs.lastRun()).toBe(first);
  });

  it("beginRun after a completed run resets timeS, kindsSeen and shieldsUsed", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(2, [obstacle("asteroid")], 1);
    rs.noteShieldAbsorb();
    rs.noteShieldAbsorb();
    const first = mustEnd(rs, 1, 10, 500, true);
    expect(first.timeS).toBe(2);
    expect(first.hostileKindsSeen).toEqual(["asteroid"]);
    expect(first.shieldsUsed).toBe(2);

    rs.beginRun();
    rs.sampleRun(0.25, [], 0);
    const second = mustEnd(rs, 0, 0, 0, true);
    expect(second.timeS).toBe(0.25);
    expect(second.hostileKindsSeen).toEqual([]);
    expect(second.shieldsUsed).toBe(0);
  });

  it("records topSpeed from the runner during sampleRun and resets it on beginRun", async () => {
    const { rs } = await freshRun();
    const runner = await import("./runner");
    rs.beginRun();
    const r = runner.mainRunner();
    runner.stepRunner(r, 0.1, { dx: 0, dy: 0 });
    r.speed = 40;
    rs.sampleRun(0.5, [], 0);
    expect(mustEnd(rs).topSpeed).toBeGreaterThanOrEqual(40);

    rs.beginRun();
    r.speed = 0;
    rs.sampleRun(0.25, [], 0);
    expect(mustEnd(rs).topSpeed).toBe(0);
  });

  it("lastRun() keeps the old report through the next beginRun, then updates on the next endRun", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(1, [], 0);
    const first = mustEnd(rs, 0, 5, 100, true);
    expect(rs.lastRun()).toBe(first);

    rs.beginRun();
    expect(rs.lastRun()).toBe(first);
    expect(rs.lastRun()!.distance).toBe(100);
    expect(rs.lastRun()!.coins).toBe(5);

    rs.sampleRun(0.25, [], 0);
    const second = mustEnd(rs, 1, 6, 250, false);
    expect(rs.lastRun()).toBe(second);
    expect(rs.lastRun()!.distance).toBe(250);
  });
});

// ---------------------------------------------------------------------------
// 2. Sampling bounds: reach window, live prefix, hostile-only kinds
// ---------------------------------------------------------------------------
describe("sampling bounds", () => {
  it("records hostile kinds exactly at the reach boundaries (|z| <= 120, |x| <= 20)", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(
      0.1,
      [
        obstacle("asteroid", { z: -120, x: -20 }),
        obstacle("satellite", { z: -120, x: 20 }),
        obstacle("debris", { z: -60, x: 0 }),
      ],
      3
    );
    expect(mustEnd(rs).hostileKindsSeen).toEqual(["asteroid", "debris", "satellite"]);
  });

  it("ignores obstacles outside the reach window (z -150, z -121, x +/-21, z +150)", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(
      0.1,
      [
        obstacle("asteroid", { z: -150 }),
        obstacle("satellite", { z: -121 }),
        obstacle("debris", { x: 21 }),
        obstacle("debris", { x: -21 }),
        obstacle("asteroid", { z: 150 }),
      ],
      5
    );
    expect(mustEnd(rs).hostileKindsSeen).toEqual([]);
  });

  it("never records coin, slowmo, shield or repair kinds, even inside the reach window", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(
      0.1,
      [obstacle("coin"), obstacle("slowmo"), obstacle("shield"), obstacle("repair")],
      4
    );
    expect(mustEnd(rs).hostileKindsSeen).toEqual([]);
  });

  it("only the first `count` slots are examined: hostile at index 3 with count 2 is missed", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    const obstacles = [
      obstacle("coin"),
      obstacle("slowmo"),
      obstacle("coin"),
      obstacle("satellite"),
      obstacle("debris"),
    ];
    rs.sampleRun(0.1, obstacles, 2);
    expect(mustEnd(rs).hostileKindsSeen).toEqual([]);
  });

  it("hostile inside the live prefix is recorded when count covers its slot", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    const obstacles = [obstacle("coin"), obstacle("satellite"), obstacle("debris")];
    rs.sampleRun(0.1, obstacles, 2);
    expect(mustEnd(rs).hostileKindsSeen).toEqual(["satellite"]);
  });

  it("count larger than the array clamps to obstacles.length", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(0.1, [obstacle("coin"), obstacle("debris")], 99);
    expect(mustEnd(rs).hostileKindsSeen).toEqual(["debris"]);
  });

  it("stale slots beyond the live prefix are ignored: hostile at index 2 with count 2 is not seen", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    // index 2 simulates a pooled slot left over from a previous row.
    const obstacles = [obstacle("coin"), obstacle("coin"), obstacle("asteroid")];
    rs.sampleRun(0.1, obstacles, 2);
    expect(mustEnd(rs).hostileKindsSeen).toEqual([]);
  });

  it("a non-finite count examines zero slots, and a later finite count still works", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    const obstacles = [obstacle("asteroid")];
    rs.sampleRun(0.1, obstacles, Number.NaN);
    rs.sampleRun(0.1, obstacles, Number.POSITIVE_INFINITY);
    rs.sampleRun(0.1, obstacles, Number.NEGATIVE_INFINITY);
    expect(mustEnd(rs).hostileKindsSeen).toEqual([]);

    rs.beginRun();
    rs.sampleRun(0.1, obstacles, 1);
    expect(mustEnd(rs).hostileKindsSeen).toEqual(["asteroid"]);
  });
});

// ---------------------------------------------------------------------------
// 3. dt guards: inactive module and non-positive / non-finite steps
// ---------------------------------------------------------------------------
describe("dt guards", () => {
  it("sampleRun while no run is active leaves no trace (endRun also returns null)", async () => {
    const { rs } = await freshRun();
    rs.sampleRun(5, [obstacle("asteroid")], 1);
    expect(rs.endRun(0, 0, 0, true)).toBeNull();
    rs.beginRun();
    expect(mustEnd(rs, 0, 0, 0, true)).toEqual({
      distance: 0,
      coins: 0,
      galaxyIndex: 0,
      timeS: 0,
      topSpeed: 0,
      hostileKindsSeen: [],
      shieldsUsed: 0,
      shieldRemaining: true,
      endedAt: expect.any(String),
      shipId: "frog",
      shipName: "Finn the Frog",
      maxCombo: 0,
      nearMisses: 0,
      bonusScore: 0,
      hitsTaken: 0,
      slowmoUsed: 0,
      bountiesCompleted: 0,
      causeOfCrash: null,
    });
    expect(rs.lastRun()).not.toBeNull();
  });

  it("NaN, 0 and -1 dt values are ignored: timeS unchanged and obstacle body skipped", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.sampleRun(Number.NaN, [obstacle("asteroid")], 1);
    rs.sampleRun(0, [obstacle("asteroid")], 1);
    rs.sampleRun(-1, [obstacle("asteroid")], 1);
    rs.sampleRun(0.5, [], 0);
    const report = mustEnd(rs, 0, 0, 0, true);
    // A missing dt guard would poison timeS (NaN would clamp to 0 here).
    expect(report.timeS).toBe(0.5);
    // The invalid calls also never reached the obstacle loop.
    expect(report.hostileKindsSeen).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 4. noteShieldAbsorb: active-window counting
// ---------------------------------------------------------------------------
describe("noteShieldAbsorb", () => {
  it("counts only while a run is active", async () => {
    const { rs } = await freshRun();
    rs.noteShieldAbsorb();
    rs.beginRun();
    rs.noteShieldAbsorb();
    rs.noteShieldAbsorb();
    expect(mustEnd(rs).shieldsUsed).toBe(2);
  });

  it("ignores calls after endRun and resets via beginRun", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    rs.noteShieldAbsorb();
    const first = mustEnd(rs);
    expect(first.shieldsUsed).toBe(1);

    rs.noteShieldAbsorb(); // inactive: run already ended
    rs.beginRun();
    rs.sampleRun(0.1, [], 0);
    expect(mustEnd(rs).shieldsUsed).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 5. endRun clamps: corrupt primitive inputs never reach the report
// ---------------------------------------------------------------------------
describe("endRun clamps", () => {
  it("NaN and Infinity primitives clamp to 0 and JSON.stringify stays NaN-free", async () => {
    const { rs } = await freshRun();
    rs.beginRun();
    const nanReport = mustEnd(rs, Number.NaN, Number.NaN, Number.NaN, true);
    expect(nanReport.distance).toBe(0);
    expect(nanReport.coins).toBe(0);
    expect(nanReport.galaxyIndex).toBe(0);
    expect(JSON.stringify(nanReport)).not.toContain("NaN");

    rs.beginRun();
    const infReport = mustEnd(
      rs,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      true
    );
    expect(infReport.distance).toBe(0);
    expect(infReport.coins).toBe(0);
    expect(infReport.galaxyIndex).toBe(0);
    expect(JSON.stringify(infReport)).not.toContain("Infinity");

    // The corrupted report also formats cleanly for the Console view.
    expect(rs.formatRunReport(nanReport)).not.toContain("NaN");
    expect(rs.formatRunReport(nanReport)).toContain("Score: 0 + 0 = 0");
  });
});

// ---------------------------------------------------------------------------
// 6. formatRunReport: plain-text report for the Console and clipboard
// ---------------------------------------------------------------------------
describe("formatRunReport", () => {
  it("opens with the Void Chaser run report header line", async () => {
    const { rs } = await freshRun();
    const out = rs.formatRunReport(stats());
    expect(out.split("\n")[0]).toBe("Void Chaser run report");
    expect(out).toContain("Void Chaser run report");
  });

  it("prints the exact score line math (3421 + 270 = 3691), floored", async () => {
    const { rs } = await freshRun();
    const out = rs.formatRunReport(stats({ distance: 3421, coins: 27 }));
    expect(out).toContain("Distance: 3421");
    expect(out).toContain("Crystals: 27");
    expect(out).toContain("Score: 3421 + 270 = 3691");

    // Fractional inputs floor before the math, keeping the line consistent.
    const frac = rs.formatRunReport(stats({ distance: 3421.9, coins: 27.5 }));
    expect(frac).toContain("Score: 3421 + 270 = 3691");
  });

  it("names galaxies from STAGE_CATALOG for index 0, 2 and 3, with clamps for bad indices", async () => {
    const { rs, stages } = await freshRun();
    for (const i of [0, 2, 3]) {
      const out = rs.formatRunReport(stats({ galaxyIndex: i }));
      expect(out).toContain(`Galaxy reached: ${stages.STAGE_CATALOG[i].name}`);
    }
    // Pinned names so the lookup is checked against the catalog, not itself.
    expect(stages.STAGE_CATALOG[0].name).toBe("Violet Drift");
    expect(stages.STAGE_CATALOG[2].name).toBe("Ember Wastes");
    expect(stages.STAGE_CATALOG[3].name).toBe("Amber Shroud");
    expect(stages.STAGE_CATALOG[7].name).toBe("Event Horizon");
    // Out-of-range clamps to the last galaxy; non-finite falls back.
    expect(rs.formatRunReport(stats({ galaxyIndex: 99 }))).toContain(
      "Galaxy reached: Event Horizon"
    );
    expect(rs.formatRunReport(stats({ galaxyIndex: Number.NaN }))).toContain(
      "Galaxy reached: Violet Drift"
    );
  });

  it("prints 'none' for hazards when no kinds were seen, else the kind list", async () => {
    const { rs } = await freshRun();
    expect(rs.formatRunReport(stats({ hostileKindsSeen: [] }))).toContain(
      "Hazards seen: none"
    );
    expect(
      rs.formatRunReport(stats({ hostileKindsSeen: ["asteroid", "debris"] }))
    ).toContain("Hazards seen: asteroid, debris");
  });

  it("uses singular 'charge' at 1 and plural 'charges' otherwise, plus shield end state", async () => {
    const { rs } = await freshRun();
    expect(rs.formatRunReport(stats({ shieldsUsed: 1 }))).toContain(
      "Shield: 1 charge used"
    );
    expect(rs.formatRunReport(stats({ shieldsUsed: 1 }))).not.toContain("charges");
    expect(rs.formatRunReport(stats({ shieldsUsed: 0 }))).toContain(
      "Shield: 0 charges used"
    );
    expect(rs.formatRunReport(stats({ shieldsUsed: 3 }))).toContain(
      "Shield: 3 charges used"
    );
    expect(rs.formatRunReport(stats({ shieldsUsed: 2, shieldRemaining: false }))).toContain(
      "spent"
    );
    expect(rs.formatRunReport(stats({ shieldRemaining: true }))).toContain(
      "held at end"
    );
  });

  it("formats time with exactly one decimal place", async () => {
    const { rs } = await freshRun();
    expect(rs.formatRunReport(stats({ timeS: 12.34 }))).toContain("Time: 12.3 s");
    expect(rs.formatRunReport(stats({ timeS: 5 }))).toContain("Time: 5.0 s");
    expect(rs.formatRunReport(stats({ timeS: 12.36 }))).toContain("Time: 12.4 s");
  });

  it("never prints NaN for corrupt RunStats fields", async () => {
    const { rs } = await freshRun();
    const out = rs.formatRunReport(
      stats({
        distance: Number.NaN,
        coins: Number.NaN,
        galaxyIndex: Number.NaN,
        timeS: Number.NaN,
        topSpeed: Number.NaN,
        shieldsUsed: Number.NaN,
      })
    );
    expect(out).not.toContain("NaN");
    expect(out).toContain("Distance: 0");
    expect(out).toContain("Crystals: 0");
    expect(out).toContain("Score: 0 + 0 = 0");
    expect(out).toContain("Time: 0.0 s");
    expect(out).toContain("Top speed: 0");
    expect(out).toContain("Shield: 0 charges used");
  });
});
