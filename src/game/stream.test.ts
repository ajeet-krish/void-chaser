// Phase 5.2 stream invariants: determinism, passability, first-hazard
// distance, two-block discipline, spacing bounds, pool bounds, despawn and
// reset. Phase 5.3 adds pickup dressing: coin placement, boost discipline,
// removeRecord/findById and isHostile classification. Playtest round 2
// (SPEED_START 18, PICKUP_RADIUS 1.1, probabilistic 45% coin dressing and
// breather-only shield rings) reworks the coin suite into a dressed-fraction
// band and adds a shield-discipline suite. Playtest round 3 replaces boosts
// with slow motion (kind "slowmo", cooldown 8 rows, chance 0.35) and adds
// the repair suite: the breather chain is slow-mo XOR shield XOR repair, and
// repair cells only dress breathers while r.hp < HP_MAX. The stream is a
// module singleton, so every test reseeds it first and drives it with fixed
// dt = 0.05 s steps in the order the scene rig uses: stepRunner first
// (which grows distance), then advanceStream.
import { beforeEach, describe, expect, it } from "vitest";
import {
  STREAM_TUNING,
  activeObstacles,
  advanceStream,
  findById,
  getStream,
  isHostile,
  removeRecord,
  resetStream,
} from "./stream";
import { createRunner, stepRunner, applyHit, RUNNER_TUNING } from "./runner";
import type { ObstacleRecord, Runner, SteerIntent, StreamState } from "./types";

const DT = 0.05;
const IDLE: SteerIntent = { dx: 0, dy: 0 };
const SCRIPT_SEED = 12345;

/** One simulation tick in scene-rig order: runner first, stream second. */
function tick(r: Runner, s: StreamState): void {
  stepRunner(r, DT, IDLE);
  advanceStream(s, r);
}

/** Live records only: the active array beyond activeCount holds stale refs. */
function liveRecords(s: StreamState): ObstacleRecord[] {
  return activeObstacles(s).slice(0, s.activeCount);
}

/** Identity of every live record at one tick boundary, in active order. */
function snapshotTick(s: StreamState, tickIndex: number): string[] {
  return liveRecords(s).map(
    (o) => `${tickIndex}:${o.id}:${o.kind}:${o.x}:${o.y}:${o.spawnDistance}:${o.radius}`,
  );
}

/** Scripted run from a fresh runner: per-tick record lines for comparison. */
function collectSequence(seed: number, ticks: number): string[] {
  resetStream(seed);
  const s = getStream();
  const r = createRunner();
  const out: string[] = [];
  for (let i = 0; i < ticks; i++) {
    tick(r, s);
    out.push(...snapshotTick(s, i));
  }
  return out;
}

/** Scalar stream state, used to prove resetStream restores pristine values. */
function streamScalars(): Record<string, number | boolean> {
  const s = getStream();
  return {
    seed: s.seed,
    rngState: s.rngState,
    nextRowDistance: s.nextRowDistance,
    lastDistance: s.lastDistance,
    activeCount: s.activeCount,
    idCounter: s.idCounter,
    freeLength: s.free.length,
    previousRowBlockedTwo: s.previousRowBlockedTwo,
    // Playtest round 3: all three breather cooldown counters restart at 0
    // on reset (rowsSinceBoost became rowsSinceSlowmo; rowsSinceRepair is new).
    rowsSinceSlowmo: s.rowsSinceSlowmo,
    rowsSinceShield: s.rowsSinceShield,
    rowsSinceRepair: s.rowsSinceRepair,
  };
}

beforeEach(() => resetStream(SCRIPT_SEED));

describe("stream determinism", () => {
  it("same seed and identical stepping reproduces the same records; another seed diverges", () => {
    const a = collectSequence(SCRIPT_SEED, 200);
    const b = collectSequence(SCRIPT_SEED, 200);
    expect(a.length, "sample must be substantial").toBeGreaterThan(100);
    expect(b).toEqual(a);

    const other = collectSequence(987654321, 200);
    expect(other, "a different seed must produce different records").not.toEqual(a);
  });
});

describe("stream passability", () => {
  it("no row ever occupies more than 2 of the 3 COL_X columns", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    // Union across the run: despawn removes records, so a per-tick snapshot
    // alone could miss a row's full occupancy.
    const columnsByRow = new Map<number, Set<number>>();
    const violations: string[] = [];

    for (let i = 0; i < 4000; i++) {
      tick(r, s);
      const live = liveRecords(s);

      const perTick = new Map<number, Set<number>>();
      for (const o of live) {
        let cols = perTick.get(o.spawnDistance);
        if (!cols) {
          cols = new Set();
          perTick.set(o.spawnDistance, cols);
        }
        cols.add(o.x);
      }
      for (const [rowD, cols] of perTick) {
        if (cols.size > 2) {
          violations.push(`tick ${i}: row ${rowD} blocks ${cols.size} columns`);
        }
      }

      for (const o of live) {
        let cols = columnsByRow.get(o.spawnDistance);
        if (!cols) {
          cols = new Set();
          columnsByRow.set(o.spawnDistance, cols);
        }
        cols.add(o.x);
      }
    }

    expect(violations).toEqual([]);
    expect(columnsByRow.size, "run must generate many rows").toBeGreaterThan(100);
    for (const [rowD, cols] of columnsByRow) {
      expect(
        cols.size,
        `row ${rowD} blocks ${cols.size} columns: ${[...cols].join(",")}`,
      ).toBeLessThanOrEqual(2);
      for (const x of cols) {
        expect(STREAM_TUNING.COL_X, `column ${x} of row ${rowD}`).toContain(x);
      }
    }
  });
});

describe("stream first hazard", () => {
  it("no record ever spawns closer than FIRST_HAZARD_DISTANCE", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    let minSpawn = Infinity;
    let sawAny = false;
    for (let i = 0; i < 3000; i++) {
      tick(r, s);
      for (const o of liveRecords(s)) {
        sawAny = true;
        if (o.spawnDistance < minSpawn) minSpawn = o.spawnDistance;
      }
    }
    expect(sawAny).toBe(true);
    expect(minSpawn).toBeGreaterThanOrEqual(STREAM_TUNING.FIRST_HAZARD_DISTANCE);
    // The pre-roll row itself sits exactly at the horizon start.
    expect(minSpawn).toBe(STREAM_TUNING.FIRST_HAZARD_DISTANCE);
  });
});

describe("stream two-block discipline", () => {
  it("two-obstacle rows never appear before distance 300 and never sit adjacent", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    const idsByRow = new Map<number, Set<number>>();
    const generatedRows = new Set<number>();

    for (let i = 0; i < 6000; i++) {
      stepRunner(r, DT, IDLE);
      const before = s.nextRowDistance;
      advanceStream(s, r);
      // After the first tick at most one row is generated per tick, so
      // watching nextRowDistance captures every generated row distance.
      if (s.nextRowDistance !== before) generatedRows.add(before);
      for (const o of liveRecords(s)) {
        let ids = idsByRow.get(o.spawnDistance);
        if (!ids) {
          ids = new Set();
          idsByRow.set(o.spawnDistance, ids);
        }
        ids.add(o.id);
      }
    }

    // Full row order including breathers (generated rows with 0 records).
    // A breather breaks consecutiveness exactly as the production
    // previousRowBlockedTwo flag is cleared, so adjacency is measured over
    // this complete order rather than over rows that happen to have records.
    const rowOrder = [...new Set([...generatedRows, ...idsByRow.keys()])].sort(
      (a, b) => a - b,
    );
    expect(rowOrder.length, "run must generate many rows").toBeGreaterThan(200);

    const violations: string[] = [];
    let twoBlockRows = 0;
    for (let i = 0; i < rowOrder.length; i++) {
      const d = rowOrder[i];
      const count = idsByRow.get(d)?.size ?? 0;
      if (count < 2) continue;
      twoBlockRows++;
      if (d < 300) {
        violations.push(`two-block row at spawnDistance ${d} < 300`);
      }
      const next = rowOrder[i + 1];
      if (next !== undefined && (idsByRow.get(next)?.size ?? 0) >= 2) {
        violations.push(`adjacent two-block rows ${d} and ${next}`);
      }
    }
    expect(twoBlockRows, "difficulty must engage so the rule is exercised").toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });
});

describe("stream spacing", () => {
  it("generated gaps stay within [GAP_MIN, GAP_MAX] and widen as speed grows", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    const rows: number[] = [];
    let fillRows: number[] = [];
    for (let i = 0; i < 4000; i++) {
      stepRunner(r, DT, IDLE);
      const before = s.nextRowDistance;
      advanceStream(s, r);
      if (i === 0) {
        // First-call atomic fill: every record spawned by that single
        // advanceStream holds its row's exact spawnDistance, which the
        // one-change-per-tick rows[] capture cannot decompose. Coins dress
        // off-row path distances and are filtered out; two-block rows can
        // repeat a position, so the set dedupes them.
        const fillSeen = new Set<number>();
        for (const rec of liveRecords(s)) {
          if (rec.kind !== "coin") fillSeen.add(rec.spawnDistance);
        }
        fillRows = [...fillSeen].sort((a, b) => a - b);
      }
      if (s.nextRowDistance !== before) rows.push(before);
    }

    expect(rows.length).toBeGreaterThan(100);
    expect(rows[0]).toBe(STREAM_TUNING.FIRST_HAZARD_DISTANCE);

    // Playtest round 2: the ramp starts at SPEED_START = 18, so the raw
    // first-row gap 18 * 0.6 = 10.8 sits below GAP_MIN. rowGapAt must clamp
    // it, which the exact-GAP_MIN observation below proves.
    expect(
      RUNNER_TUNING.SPEED_START * STREAM_TUNING.ROW_INTERVAL_S,
      "slow start must need the GAP_MIN clamp",
    ).toBeLessThan(STREAM_TUNING.GAP_MIN);

    const deltas: number[] = [];
    for (let i = 1; i < rows.length; i++) deltas.push(rows[i] - rows[i - 1]);

    // deltas[0] spans the first advanceStream, which fills the horizon
    // atomically (at HORIZON 150 it packs every slow-start row from 40 up
    // to ~145 into one call), so it covers several real gaps at once. It is
    // exempt alongside the 0 to 40 pre-roll (which never enters this list
    // because rows start at 40). Every later delta is exactly one generated
    // gap.
    const gapViolations: string[] = [];
    for (let i = 1; i < deltas.length; i++) {
      const g = deltas[i];
      if (g < STREAM_TUNING.GAP_MIN - 1e-9 || g > STREAM_TUNING.GAP_MAX + 1e-9) {
        gapViolations.push(`gap ${i} = ${g} (${rows[i]} to ${rows[i + 1]})`);
      }
    }
    expect(gapViolations).toEqual([]);

    // The GAP_MIN clamp is actually exercised by real generation. Because
    // the first call atomically fills the whole HORIZON window, every
    // slow-start gap sits inside the exempted deltas[0] span, and the first
    // individually recorded delta already sits past the clamp knee, so the
    // clamped gaps can no longer appear in deltas at all. The fill records
    // still expose each row's exact position: at least one pair of adjacent
    // first-fill rows must then sit exactly GAP_MIN apart (the precondition
    // above proves the raw slow-start gap needs the clamp), instead of the
    // pre-round-2 ~15.9 unclamped value.
    expect(fillRows.length, "first fill must record several rows").toBeGreaterThan(1);
    const fillGaps = fillRows.slice(1).map((p, i) => p - fillRows[i]);
    expect(Math.min(...fillGaps), "slow-start fill gaps must clamp at GAP_MIN").toBe(
      STREAM_TUNING.GAP_MIN,
    );

    // Arrival-speed prediction: rows generated while the runner was still
    // before distance 100 (spawnDistance < 100 + HORIZON) sit tighter than
    // rows generated after distance 3000, where speed has nearly saturated.
    const earlyMax = 100 + STREAM_TUNING.HORIZON;
    const earlyGaps = deltas.filter((_, i) => i > 0 && rows[i] < earlyMax);
    const lateGaps = deltas.filter((_, i) => rows[i] > 3000);
    expect(earlyGaps.length).toBeGreaterThanOrEqual(3);
    expect(lateGaps.length).toBeGreaterThanOrEqual(3);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const earlyMean = mean(earlyGaps);
    const lateMean = mean(lateGaps);
    expect(earlyMean).toBeGreaterThanOrEqual(STREAM_TUNING.GAP_MIN);
    expect(lateMean).toBeLessThanOrEqual(STREAM_TUNING.GAP_MAX);
    expect(lateMean, `late ${lateMean} must exceed early ${earlyMean}`).toBeGreaterThan(earlyMean);
  });
});

describe("stream pool bounds", () => {
  it("10,000 ticks keep live records within the dressed worst case and the free list conserved", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();

    // Dressed worst case (Phase 5.3 pickup dressing), derived from tuning:
    // - A record despawns once z > DESPAWN_BEHIND and rows generate while
    //   spawnDistance < distance + HORIZON, so every live record sits in the
    //   window [distance - DESPAWN_BEHIND, distance + HORIZON): width
    //   HORIZON + DESPAWN_BEHIND = 162 units.
    // - Rows are spaced at least GAP_MIN = 15 units (rowGapAt clamps), so at
    //   most floor(162 / 15) + 1 = 11 distinct row distances are live at once.
    //   Every coin maps to its dressed parent row (coins lead by 12/8/4 and
    //   never outlive it: a coin is live only while its parent row, 12 units
    //   ahead, still sits inside the same window), so parent rows stay inside
    //   the window.
    // - A hostile row dresses with at most 2 hostile records plus COIN_COUNT
    //   3 coins = 5 records (COIN_COUNT is private to stream.ts). A breather
    //   row (playtest round 3: slow-mo XOR shield XOR repair) carries at most
    //   1 pickup, which is <= 5 as well.
    // bound = 11 rows * 5 records = 55. (Round 2 kept +1 slack for a live
    // boost: 36. Breather pickups replace nothing on hostile rows, so the
    // slack is unnecessary now; observed max live: 18 with seed 12345 over
    // 10,000 ticks.)
    const windowUnits = STREAM_TUNING.HORIZON + STREAM_TUNING.DESPAWN_BEHIND; // 162
    const maxLiveRows = Math.floor(windowUnits / STREAM_TUNING.GAP_MIN) + 1; // 11
    const maxPerDressedRow = 2 + 3; // 2 hostile records + 3 coins
    const DRESSED_BOUND = maxLiveRows * maxPerDressedRow; // 55
    expect(DRESSED_BOUND).toBe(55);

    let maxLive = 0;
    const capViolations: string[] = [];
    const conservationViolations: string[] = [];
    const overBound: string[] = [];

    for (let i = 0; i < 10000; i++) {
      tick(r, s);
      if (s.activeCount > STREAM_TUNING.POOL_CAPACITY) {
        capViolations.push(`tick ${i}: activeCount ${s.activeCount}`);
      }
      // Free-list conservation: every pool record is live or free, never
      // both, never neither, so the list can never underflow.
      if (s.activeCount + s.free.length !== STREAM_TUNING.POOL_CAPACITY) {
        conservationViolations.push(
          `tick ${i}: active ${s.activeCount} + free ${s.free.length} != ${STREAM_TUNING.POOL_CAPACITY}`,
        );
      }
      if (s.activeCount > DRESSED_BOUND) {
        overBound.push(`tick ${i}: activeCount ${s.activeCount} > ${DRESSED_BOUND}`);
      }
      if (s.activeCount > maxLive) maxLive = s.activeCount;
    }

    expect(capViolations).toEqual([]);
    expect(conservationViolations).toEqual([]);
    expect(overBound).toEqual([]);
    expect(maxLive).toBeLessThanOrEqual(DRESSED_BOUND);
    expect(maxLive).toBeGreaterThan(0);
    expect(r.distance).toBeGreaterThan(20000);
    // activeObstacles returns the fixed-capacity array; live entries are
    // the [0, activeCount) prefix the API documents.
    expect(activeObstacles(s).length).toBe(STREAM_TUNING.POOL_CAPACITY);
  });
});

describe("stream despawn", () => {
  it("records past DESPAWN_BEHIND are gone at every tick boundary", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    let maxZ = -Infinity;
    let sawFirstRow = false;
    const behind: string[] = [];

    for (let i = 0; i < 2000; i++) {
      tick(r, s);
      for (const o of liveRecords(s)) {
        if (o.spawnDistance === STREAM_TUNING.FIRST_HAZARD_DISTANCE) sawFirstRow = true;
        if (o.z > maxZ) maxZ = o.z;
        if (o.z > STREAM_TUNING.DESPAWN_BEHIND) {
          behind.push(`tick ${i}: spawn ${o.spawnDistance} z=${o.z}`);
        }
      }
    }

    expect(sawFirstRow, "the first row must actually spawn").toBe(true);
    expect(behind).toEqual([]);
    expect(maxZ).toBeLessThanOrEqual(STREAM_TUNING.DESPAWN_BEHIND);
    // By the end of the run the first row is long past the ship.
    expect(
      liveRecords(s).some((o) => o.spawnDistance === STREAM_TUNING.FIRST_HAZARD_DISTANCE),
      "first row must have despawned",
    ).toBe(false);
    expect(r.distance).toBeGreaterThan(1000);
  });
});

describe("stream reset", () => {
  it("resetStream reseeds: pristine scalars and identical first 50 ticks", () => {
    resetStream(24680);
    const pristine = streamScalars();
    const freshSeq = collectSequence(24680, 50);

    // Dirty the singleton well past the first rows.
    const s = getStream();
    const r = createRunner();
    for (let i = 0; i < 500; i++) tick(r, s);
    expect(streamScalars()).not.toEqual(pristine);

    // Reseed and replay: record-for-record identical to the fresh run.
    const replay = collectSequence(24680, 50);
    expect(replay).toEqual(freshSeq);

    resetStream(24680);
    expect(streamScalars()).toEqual(pristine);
  });
});

// Phase 5.3: pickup dressing (coins on hostile rows, boosts on breathers),
// record removal helpers and hostile classification.

/** Mirrors the private COIN_LEAD_FIRST = 12 in stream.ts: hostile rows at or
 *  beyond FIRST_HAZARD_DISTANCE + 12 = 52 are the only rows eligible for a
 *  coin line. Coins lead their row by 12/8/4, so the earliest possible coin
 *  sits at 40; with seed 12345 the first dressed row is 100, so the observed
 *  minimum coin spawnDistance is 88. */
const FIRST_DRESSED_ROW = STREAM_TUNING.FIRST_HAZARD_DISTANCE + 12; // 52
/** Pickup radius for coin, shield, slow-mo and repair cells, mirrored from
 *  stream.ts PICKUP_RADIUS (playtest round 2: 1.4 -> 1.1; unchanged in round 3). */
const PICKUP_RADIUS = 1.1;
/** Mirrors the private SLOWMO_COOLDOWN_ROWS = 8 in stream.ts (playtest
 *  round 3: slow motion replaced the boost with the same cadence). */
const SLOWMO_COOLDOWN_ROWS = 8;

describe("stream coin dressing", () => {
  it("dresses a 45% fraction of eligible rows; dressed coins keep radius 1.1 and the free-column lead rule exactly", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();

    const coinIds = new Set<number>();
    let coinCount = 0;
    let minCoinSpawn = Infinity;
    const fieldViolations: string[] = [];
    const hostileRows = new Set<number>();
    const hostileCols = new Map<number, Set<number>>();
    const coinCols = new Map<number, Set<number>>();

    for (let i = 0; i < 10000; i++) {
      tick(r, s);
      for (const o of liveRecords(s)) {
        if (o.kind === "coin") {
          if (!coinIds.has(o.id)) {
            coinIds.add(o.id);
            coinCount++;
            if (o.spawnDistance < minCoinSpawn) minCoinSpawn = o.spawnDistance;
            // Structural floor: coins dress rows >= 52 and lead them by
            // 12/8/4, so a coin sits at row - 12 + i * 4 >= 40.
            if (o.spawnDistance < STREAM_TUNING.FIRST_HAZARD_DISTANCE) {
              fieldViolations.push(
                `coin ${o.id} spawnDistance ${o.spawnDistance} < FIRST_HAZARD_DISTANCE`,
              );
            }
            // Playtest round 2 (c): no coin line starts before the dressing
            // gate FIRST_HAZARD_DISTANCE + 12. Structurally the gate keys the
            // parent row (asserted by the reverse rule below); the coin floor
            // itself is seed-pinned here (seed 12345: first dressed row 100,
            // earliest coin 88 >= 52).
            if (o.spawnDistance < FIRST_DRESSED_ROW) {
              fieldViolations.push(
                `coin ${o.id} spawnDistance ${o.spawnDistance} < ${FIRST_DRESSED_ROW}`,
              );
            }
            if (!STREAM_TUNING.COL_X.includes(o.x)) {
              fieldViolations.push(`coin ${o.id} x ${o.x} outside COL_X`);
            }
            if (o.radius !== PICKUP_RADIUS) {
              fieldViolations.push(`coin ${o.id} radius ${o.radius} != ${PICKUP_RADIUS}`);
            }
            if (o.spin !== 0) fieldViolations.push(`coin ${o.id} spin ${o.spin} != 0`);
            if (o.y !== 0) fieldViolations.push(`coin ${o.id} y ${o.y} != 0`);
          }
          let xs = coinCols.get(o.spawnDistance);
          if (!xs) {
            xs = new Set();
            coinCols.set(o.spawnDistance, xs);
          }
          xs.add(o.x);
        } else if (isHostile(o.kind)) {
          hostileRows.add(o.spawnDistance);
          let cols = hostileCols.get(o.spawnDistance);
          if (!cols) {
            cols = new Set();
            hostileCols.set(o.spawnDistance, cols);
          }
          cols.add(o.x);
        }
      }
    }

    expect(fieldViolations).toEqual([]);
    // Playtest round 2 tuning pins (the band below is driven by the chance).
    expect(STREAM_TUNING.COIN_DRESS_CHANCE).toBe(0.45);
    expect(coinCount, "run must dress many rows").toBeGreaterThan(500);
    expect(coinCols.size).toBeGreaterThan(100);
    expect(minCoinSpawn).toBeGreaterThanOrEqual(FIRST_DRESSED_ROW);

    // Each coin group (one spawnDistance) sits in exactly one column and
    // never lands on a hostile row distance: coins lead their row by 12/8/4
    // while rows sit at least GAP_MIN = 15 apart, so the two distance sets
    // are disjoint. This is also why the Phase 5.2 passability test
    // (<= 2 columns per spawnDistance group) still holds with coins present.
    for (const [csd, xs] of coinCols) {
      expect(
        xs.size,
        `coin distance ${csd} spans columns ${[...xs].join(",")}`,
      ).toBe(1);
      expect(
        hostileRows.has(csd),
        `coin distance ${csd} equals a hostile row distance`,
      ).toBe(false);
    }

    // Presence is probabilistic since playtest round 2 (COIN_DRESS_CHANCE =
    // 0.45 rolls after the distance gate). Over 10,000 ticks with seed 12345:
    // 724 eligible rows, 307 dressed = 0.4240 (band [0.25, 0.65] around the
    // 0.45 chance; binomial 1-sigma at n=724 is 0.019). For every row that
    // DID dress, the exact forward rule still holds: all three coins at
    // row - 12 / - 8 / - 4, one column, never the column the row blocks.
    const colViolations: string[] = [];
    const missingCoins: string[] = [];
    let eligibleRows = 0;
    let dressedRows = 0;
    for (const rowD of hostileRows) {
      if (rowD < FIRST_DRESSED_ROW) continue;
      eligibleRows++;
      if (!coinCols.has(rowD - 12)) continue; // undressed by the 45% roll
      dressedRows++;
      const rowHostile = hostileCols.get(rowD);
      expect(rowHostile, `row ${rowD} must have hostile records`).toBeDefined();
      const coinXs = new Set<number>();
      for (let i = 0; i < 3; i++) {
        // Same expression as stream.ts (rowDistance - 12) + i * 4, so the
        // lookup keys match bitwise.
        const csd = rowD - 12 + i * 4;
        const xs = coinCols.get(csd);
        if (!xs || xs.size === 0) {
          missingCoins.push(`row ${rowD} missing coin group at ${csd}`);
          continue;
        }
        for (const x of xs) coinXs.add(x);
      }
      if (coinXs.size !== 1) {
        colViolations.push(`row ${rowD} coins span ${coinXs.size} columns: ${[...coinXs]}`);
      }
      for (const x of coinXs) {
        if (rowHostile !== undefined && rowHostile.has(x)) {
          colViolations.push(`row ${rowD}: coin column ${x} is occupied by a hostile`);
        }
      }
    }
    expect(missingCoins).toEqual([]);
    expect(colViolations).toEqual([]);

    // Dressed-fraction band: SOME but not ALL eligible rows dress.
    expect(eligibleRows, "run must expose 500+ eligible rows").toBeGreaterThanOrEqual(500);
    expect(dressedRows, "some eligible rows must dress").toBeGreaterThan(100);
    expect(eligibleRows - dressedRows, "some eligible rows must stay undressed").toBeGreaterThan(0);
    const dressedFraction = dressedRows / eligibleRows;
    expect(dressedFraction, `dressed fraction ${dressedFraction}`).toBeGreaterThanOrEqual(0.25);
    expect(dressedFraction, `dressed fraction ${dressedFraction}`).toBeLessThanOrEqual(0.65);

    // Reverse rule: no orphan coins. Every observed coin distance must be
    // one of the three lead positions of some hostile row >= 52, i.e. no
    // coin line ever stems from a row before FIRST_HAZARD_DISTANCE + 12.
    const dressedRowSet = [...hostileRows].filter((d) => d >= FIRST_DRESSED_ROW);
    const orphanCoins: number[] = [];
    for (const csd of coinCols.keys()) {
      const leads = dressedRowSet.some(
        (rowD) => Math.abs(rowD - 12 - csd) < 1e-6 || Math.abs(rowD - 8 - csd) < 1e-6 ||
          Math.abs(rowD - 4 - csd) < 1e-6,
      );
      if (!leads) orphanCoins.push(csd);
    }
    expect(orphanCoins).toEqual([]);
  });
});

describe("stream slow-mo discipline", () => {
  it("slow-mo cells sit on breather rows at least 8 rows apart and appear once per 3000 units late", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();

    const hostileRows = new Set<number>();
    const slowmoIds = new Set<number>();
    const slowmoSpawns = new Set<number>();
    const fieldViolations: string[] = [];

    for (let i = 0; i < 5000; i++) {
      tick(r, s);
      for (const o of liveRecords(s)) {
        if (isHostile(o.kind)) {
          hostileRows.add(o.spawnDistance);
        } else if (o.kind === "slowmo") {
          if (!slowmoIds.has(o.id)) {
            slowmoIds.add(o.id);
            slowmoSpawns.add(o.spawnDistance);
            if (o.x !== 0 || o.y !== 0) {
              fieldViolations.push(`slowmo ${o.id} at (${o.x}, ${o.y}) != (0, 0)`);
            }
            if (o.radius !== PICKUP_RADIUS) {
              fieldViolations.push(`slowmo ${o.id} radius ${o.radius} != ${PICKUP_RADIUS}`);
            }
            if (o.spin !== 0) fieldViolations.push(`slowmo ${o.id} spin ${o.spin} != 0`);
            if (o.spawnDistance < STREAM_TUNING.FIRST_HAZARD_DISTANCE) {
              fieldViolations.push(`slowmo ${o.id} spawnDistance ${o.spawnDistance} < 40`);
            }
          }
        }
      }
    }

    expect(fieldViolations).toEqual([]);

    // Breather rule: a slow-mo cell never shares its spawnDistance with a
    // hostile record, so its row carries no hazard.
    for (const b of slowmoSpawns) {
      expect(
        hostileRows.has(b),
        `slow-mo row ${b} also carries a hostile record`,
      ).toBe(false);
    }

    const slowmos = [...slowmoSpawns].sort((a, b) => a - b);
    // Measured with seed 12345 over 5000 ticks (playtest round 3): 15 cells.
    expect(slowmos.length, "slow-mo cells must actually appear").toBeGreaterThanOrEqual(10);

    // Cooldown rule: rowsSinceSlowmo resets on placement and needs
    // SLOWMO_COOLDOWN_ROWS = 8 more generated rows, each at least GAP_MIN
    // apart, so consecutive slow-mo cells are >= 8 * GAP_MIN = 120 units
    // apart (measured minimum gap: 276.4 units).
    const minRowSeparation = SLOWMO_COOLDOWN_ROWS * STREAM_TUNING.GAP_MIN; // 120
    for (let i = 1; i < slowmos.length; i++) {
      const gap = slowmos[i] - slowmos[i - 1];
      expect(
        gap,
        `slow-mo cells at ${slowmos[i - 1]} and ${slowmos[i]} are ${gap} apart (< ${minRowSeparation})`,
      ).toBeGreaterThanOrEqual(minRowSeparation);
    }

    // Steady supply: once the cooldown saturates (well before distance 3000),
    // every complete 3000-unit bucket late in the run holds at least one
    // slow-mo cell. With seed 12345 over 5000 ticks the buckets are 2, 4, 2.
    const bucketSize = 3000;
    const lateBuckets: number[] = [];
    for (let k = 1; (k + 1) * bucketSize <= r.distance; k++) {
      const count = slowmos.filter((b) => b >= k * bucketSize && b < (k + 1) * bucketSize).length;
      lateBuckets.push(count);
      expect(
        count,
        `bucket ${k} [${k * bucketSize}, ${(k + 1) * bucketSize}) holds ${count} slow-mo cells`,
      ).toBeGreaterThanOrEqual(1);
    }
    expect(lateBuckets.length, "run must span at least 3 complete late buckets").toBeGreaterThanOrEqual(3);
    expect(r.distance).toBeGreaterThan(12000); // measured 13744 at 5000 ticks
  });
});

// Playtest round 2/3: shield rings. Shields dress breather rows only, need
// SHIELD_COOLDOWN_ROWS = 12 generated rows since the previous shield, and are
// XOR-gated with the slow-mo cell before them and (playtest round 3) the
// repair cell after them so one breather row carries at most one pickup.

describe("stream shield discipline", () => {
  it("shields dress breather rows only, keep the 12-row cooldown, and never share a row with another pickup", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();

    const hostileRows = new Set<number>();
    const rowOrder: number[] = []; // generated row distances in order
    const shieldIds = new Set<number>();
    const slowmoIds = new Set<number>();
    const repairIds = new Set<number>();
    const pickupSeen = new Set<number>();
    const shieldSpawns: number[] = [];
    const slowmoSpawns: number[] = [];
    const pickupsByRow = new Map<number, string[]>();
    const fieldViolations: string[] = [];

    for (let i = 0; i < 15000; i++) {
      stepRunner(r, DT, IDLE);
      const before = s.nextRowDistance;
      advanceStream(s, r);
      // After the first tick at most one row is generated per tick (each gap
      // >= GAP_MIN = 15 exceeds one tick of travel), so `before` is the row
      // distance generated this tick. The first tick fills the horizon
      // atomically; its intermediate rows all sit before any pickup cooldown
      // can expire (first possible slow-mo row index 7, repair index 9,
      // shield index 11), so captured-row indices are exact for every
      // shield, slow-mo and repair below.
      if (s.nextRowDistance !== before) rowOrder.push(before);
      for (const o of liveRecords(s)) {
        if (isHostile(o.kind)) hostileRows.add(o.spawnDistance);
        if (o.kind === "shield" && !shieldIds.has(o.id)) {
          shieldIds.add(o.id);
          shieldSpawns.push(o.spawnDistance);
          if (o.radius !== PICKUP_RADIUS) {
            fieldViolations.push(`shield ${o.id} radius ${o.radius} != ${PICKUP_RADIUS}`);
          }
          if (o.x !== 0 || o.y !== 0) {
            fieldViolations.push(`shield ${o.id} at (${o.x}, ${o.y}) != (0, 0)`);
          }
          if (o.spin !== 0) fieldViolations.push(`shield ${o.id} spin ${o.spin} != 0`);
          if (o.spawnDistance < STREAM_TUNING.FIRST_HAZARD_DISTANCE) {
            fieldViolations.push(`shield ${o.id} spawnDistance ${o.spawnDistance} < 40`);
          }
        }
        if (o.kind === "slowmo" && !slowmoIds.has(o.id)) {
          slowmoIds.add(o.id);
          slowmoSpawns.push(o.spawnDistance);
        }
        if (o.kind === "repair" && !repairIds.has(o.id)) {
          repairIds.add(o.id);
        }
        if (o.kind === "shield" || o.kind === "slowmo" || o.kind === "repair") {
          if (!pickupSeen.has(o.id)) {
            pickupSeen.add(o.id);
            const kinds = pickupsByRow.get(o.spawnDistance) ?? [];
            kinds.push(o.kind);
            pickupsByRow.set(o.spawnDistance, kinds);
          }
        }
      }
    }

    expect(fieldViolations).toEqual([]);
    // Playtest round 2/3 tuning pins backing the cadence assertions below.
    expect(STREAM_TUNING.SHIELD_COOLDOWN_ROWS).toBe(12);
    expect(STREAM_TUNING.SHIELD_PLACEMENT_CHANCE).toBe(0.25);
    expect(shieldSpawns.length, "shield rings must actually appear").toBeGreaterThanOrEqual(10);
    expect(slowmoSpawns.length, "the run must also place slow-mo cells").toBeGreaterThanOrEqual(10);
    // Full-hull gate (playtest round 3): with hp == HP_MAX the repair leg of
    // the chain can never fire. Measured 0 over these 15,000 ticks.
    expect(repairIds.size, "a full hull must never dress a repair cell").toBe(0);
    expect(r.hp).toBe(RUNNER_TUNING.HP_MAX);
    expect(r.distance).toBeGreaterThan(30000);

    // Breather rule: a shield row never carries a hostile record.
    for (const d of shieldSpawns) {
      expect(hostileRows.has(d), `shield row ${d} also carries a hostile record`).toBe(false);
    }

    // Cooldown rule: map each shield to its generated-row index. Placement
    // requires rowsSinceShield >= 12, i.e. at least 12 generated rows since
    // the previous shield, so consecutive shield indices differ by >= 12 and
    // their distance gap spans >= 12 clamped gaps (>= 12 * GAP_MIN).
    const rowIndex = new Map<number, number>();
    rowOrder.forEach((d, i) => rowIndex.set(d, i));
    const shieldIdx = shieldSpawns.map((d) => rowIndex.get(d));
    expect(
      shieldIdx.every((v) => v !== undefined),
      "every shield must sit on a captured generated row",
    ).toBe(true);
    const idxs = shieldIdx as number[];
    const rowGaps: number[] = [];
    const distGaps: number[] = [];
    for (let i = 1; i < idxs.length; i++) rowGaps.push(idxs[i] - idxs[i - 1]);
    for (let i = 1; i < shieldSpawns.length; i++) {
      distGaps.push(shieldSpawns[i] - shieldSpawns[i - 1]);
    }
    expect(
      Math.min(...rowGaps),
      "shields must never sit within SHIELD_COOLDOWN_ROWS of each other",
    ).toBeGreaterThanOrEqual(STREAM_TUNING.SHIELD_COOLDOWN_ROWS);
    expect(Math.min(...distGaps), "shield distance floor").toBeGreaterThanOrEqual(
      STREAM_TUNING.SHIELD_COOLDOWN_ROWS * STREAM_TUNING.GAP_MIN,
    );

    // One pickup per breather row: the slow-mo/shield/repair XOR gate means
    // no row ever carries two pickup records (a slow-mo and a shield
    // together would show up as a 2-entry group here).
    const multiPickup = [...pickupsByRow.entries()].filter(([, kinds]) => kinds.length > 1);
    expect(multiPickup, "at most one pickup (slow-mo, shield or repair) per breather row").toEqual([]);
    // And every pickup row is a breather by construction.
    for (const d of pickupsByRow.keys()) {
      expect(hostileRows.has(d), `pickup row ${d} carries a hostile record`).toBe(false);
    }

    // Counter cadence: rowsSinceShield and rowsSinceSlowmo both increment
    // once per generated row and reset to 0 on their own placement, so each
    // equals the number of captured rows generated after the last placement
    // of that kind (both kinds appear, both last placements sit after the
    // atomic first fill).
    expect(shieldSpawns.length).toBeGreaterThanOrEqual(5);
    expect(slowmoSpawns.length).toBeGreaterThanOrEqual(5);
    const lastShieldIdx = idxs[idxs.length - 1];
    const slowmoIdx = slowmoSpawns.map((d) => rowIndex.get(d));
    expect(slowmoIdx.every((v) => v !== undefined)).toBe(true);
    const lastSlowmoIdx = slowmoIdx[slowmoIdx.length - 1] as number;
    expect(s.rowsSinceShield).toBe(rowOrder.length - 1 - lastShieldIdx);
    expect(s.rowsSinceSlowmo).toBe(rowOrder.length - 1 - lastSlowmoIdx);
  });
});

// Playtest round 3: repair cells. They sit last in the breather chain
// (slow-mo XOR shield XOR repair), need REPAIR_COOLDOWN_ROWS = 10 generated
// rows since the previous repair, and the leg only fires while
// r.hp < RUNNER_TUNING.HP_MAX. Two legs: a full hull must dress zero
// repairs over a long run, a damaged hull must dress repairs on the cadence.

describe("stream repair discipline", () => {
  it("full hull (hp = HP_MAX): zero repairs over 15000 ticks while slow-mo and shields keep spawning", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    expect(r.hp).toBe(RUNNER_TUNING.HP_MAX);

    const repairIds = new Set<number>();
    const slowmoIds = new Set<number>();
    const shieldIds = new Set<number>();
    for (let i = 0; i < 15000; i++) {
      tick(r, s);
      for (const o of liveRecords(s)) {
        if (o.kind === "repair") repairIds.add(o.id);
        if (o.kind === "slowmo") slowmoIds.add(o.id);
        if (o.kind === "shield") shieldIds.add(o.id);
      }
    }

    // The gate: a full hull must never see a repair cell, while the rest of
    // the breather chain keeps running (measured: 0 repairs, 42 slow-mo,
    // 24 shields with seed 12345).
    expect(repairIds.size, "a full hull must never dress a repair cell").toBe(0);
    expect(slowmoIds.size, "slow-mo must keep spawning on a full hull").toBeGreaterThanOrEqual(10);
    expect(shieldIds.size, "shields must keep spawning on a full hull").toBeGreaterThanOrEqual(10);
    expect(r.hp).toBe(RUNNER_TUNING.HP_MAX);
    expect(r.distance).toBeGreaterThan(40000); // measured 44741 at 15000 ticks
    // The counter still ticks up every row: nothing reset it.
    expect(s.rowsSinceRepair).toBeGreaterThan(100); // measured 1249
  });

  it("damaged hull (hp 2): repairs dress breathers with a >= 10-row cooldown, one pickup per row still holds", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    stepRunner(r, DT, IDLE);
    expect(applyHit(r), "unshielded first hit drops the hull to 2").toBe("damaged");
    expect(r.hp).toBe(2);

    const rowOrder: number[] = [];
    const hostileRows = new Set<number>();
    const pickupSeen = new Set<number>();
    const repairSpawns: number[] = [];
    const slowmoSpawns: number[] = [];
    const shieldSpawns: number[] = [];
    const pickupsByRow = new Map<number, string[]>();
    const fieldViolations: string[] = [];

    for (let i = 0; i < 15000; i++) {
      stepRunner(r, DT, IDLE);
      const before = s.nextRowDistance;
      advanceStream(s, r);
      if (s.nextRowDistance !== before) rowOrder.push(before);
      for (const o of liveRecords(s)) {
        if (isHostile(o.kind)) hostileRows.add(o.spawnDistance);
        if (o.kind === "repair" && !pickupSeen.has(o.id)) {
          repairSpawns.push(o.spawnDistance);
          if (o.radius !== PICKUP_RADIUS) {
            fieldViolations.push(`repair ${o.id} radius ${o.radius} != ${PICKUP_RADIUS}`);
          }
          if (o.x !== 0 || o.y !== 0) {
            fieldViolations.push(`repair ${o.id} at (${o.x}, ${o.y}) != (0, 0)`);
          }
          if (o.spin !== 0) fieldViolations.push(`repair ${o.id} spin ${o.spin} != 0`);
        }
        if (o.kind === "slowmo" && !pickupSeen.has(o.id)) {
          slowmoSpawns.push(o.spawnDistance);
        }
        if (o.kind === "shield" && !pickupSeen.has(o.id)) {
          shieldSpawns.push(o.spawnDistance);
        }
        if (o.kind === "repair" || o.kind === "slowmo" || o.kind === "shield") {
          if (!pickupSeen.has(o.id)) {
            pickupSeen.add(o.id);
            const kinds = pickupsByRow.get(o.spawnDistance) ?? [];
            kinds.push(o.kind);
            pickupsByRow.set(o.spawnDistance, kinds);
          }
        }
      }
    }

    expect(fieldViolations).toEqual([]);

    // Playtest round 3 tuning pins behind the cadence assertions.
    expect(STREAM_TUNING.REPAIR_COOLDOWN_ROWS).toBe(10);
    expect(STREAM_TUNING.REPAIR_PLACEMENT_CHANCE).toBe(0.25);
    expect(RUNNER_TUNING.HP_MAX).toBe(3);

    // The damaged gate: repairs do appear (measured 21 over 15000 ticks),
    // and the hull stays at the damaged value the test set (the stream never
    // collects; EndlessRig calls collectRepair on overlap).
    expect(repairSpawns.length, "a damaged hull must actually see repairs").toBeGreaterThanOrEqual(10);
    expect(r.hp).toBe(2);
    expect(r.distance).toBeGreaterThan(40000);

    // Field contract: repairs are center pickups with the shared radius.
    for (const d of repairSpawns) {
      expect(d, "repairs only dress at or beyond the first hazard").toBeGreaterThanOrEqual(
        STREAM_TUNING.FIRST_HAZARD_DISTANCE,
      );
    }

    // Breather rule: a repair row never carries a hostile record.
    for (const d of repairSpawns) {
      expect(hostileRows.has(d), `repair row ${d} also carries a hostile record`).toBe(false);
    }

    // Cooldown rule: map each repair to its generated-row index. Placement
    // requires rowsSinceRepair >= 10, so consecutive indices differ by >= 10
    // captured rows and their distance gap spans >= 10 clamped gaps
    // (measured: min row gap 10, min distance gap 370.7 units).
    const rowIndex = new Map<number, number>();
    rowOrder.forEach((d, i) => rowIndex.set(d, i));
    const repairIdx = repairSpawns.map((d) => rowIndex.get(d));
    expect(
      repairIdx.every((v) => v !== undefined),
      "every repair must sit on a captured generated row",
    ).toBe(true);
    const idxs = repairIdx as number[];
    const rowGaps: number[] = [];
    const distGaps: number[] = [];
    for (let i = 1; i < idxs.length; i++) rowGaps.push(idxs[i] - idxs[i - 1]);
    for (let i = 1; i < repairSpawns.length; i++) {
      distGaps.push(repairSpawns[i] - repairSpawns[i - 1]);
    }
    expect(
      Math.min(...rowGaps),
      "repairs must never sit within REPAIR_COOLDOWN_ROWS of each other",
    ).toBeGreaterThanOrEqual(STREAM_TUNING.REPAIR_COOLDOWN_ROWS);
    expect(Math.min(...distGaps), "repair distance floor").toBeGreaterThanOrEqual(
      STREAM_TUNING.REPAIR_COOLDOWN_ROWS * STREAM_TUNING.GAP_MIN,
    );

    // One pickup per breather row across the whole chain (slow-mo, shield
    // and repair all XOR): no row ever carries two pickup records.
    const multiPickup = [...pickupsByRow.entries()].filter(([, kinds]) => kinds.length > 1);
    expect(multiPickup, "at most one pickup per breather row").toEqual([]);
    for (const d of pickupsByRow.keys()) {
      expect(hostileRows.has(d), `pickup row ${d} carries a hostile record`).toBe(false);
    }

    // Counter cadence: rowsSinceRepair increments once per generated row and
    // resets only on a repair placement, so at the end it equals the number
    // of captured rows after the last repair (measured: 109 at 15000 ticks).
    // The other two legs keep running alongside, so their counters must
    // satisfy the same identity (measured: 44 slow-mo, 22 shields).
    expect(slowmoSpawns.length).toBeGreaterThanOrEqual(5);
    expect(shieldSpawns.length).toBeGreaterThanOrEqual(5);
    const lastRepairIdx = idxs[idxs.length - 1];
    expect(s.rowsSinceRepair).toBe(rowOrder.length - 1 - lastRepairIdx);
    const lastSlowmoIdx = rowIndex.get(slowmoSpawns[slowmoSpawns.length - 1]);
    const lastShieldIdx = rowIndex.get(shieldSpawns[shieldSpawns.length - 1]);
    expect(lastSlowmoIdx).toBeDefined();
    expect(lastShieldIdx).toBeDefined();
    expect(s.rowsSinceSlowmo).toBe(rowOrder.length - 1 - (lastSlowmoIdx as number));
    expect(s.rowsSinceShield).toBe(rowOrder.length - 1 - (lastShieldIdx as number));
  });
});

describe("stream record removal", () => {
  it("removeRecord retires a live id exactly once; unknown ids change nothing", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    for (let i = 0; i < 3000; i++) tick(r, s);

    const live = liveRecords(s);
    expect(live.length, "run must have live records").toBeGreaterThan(0);
    const target = live[Math.floor(live.length / 2)];
    const id = target.id;

    // The id is listed exactly once in the live prefix and findById returns
    // that very record.
    expect(live.filter((o) => o.id === id).length).toBe(1);
    expect(findById(s, id)).toBe(target);

    const beforeCount = s.activeCount;
    const beforeFree = s.free.length;

    expect(removeRecord(s, id)).toBe(true);
    expect(s.activeCount).toBe(beforeCount - 1);
    expect(s.free.length).toBe(beforeFree + 1);
    // Conservation still holds after the removal.
    expect(s.activeCount + s.free.length).toBe(STREAM_TUNING.POOL_CAPACITY);

    // The id is gone from the live prefix (no stale slot in [0, activeCount))
    // and the record is listed exactly once in the free list: never both.
    expect(findById(s, id)).toBeNull();
    expect(liveRecords(s).some((o) => o.id === id)).toBe(false);
    expect(s.free.filter((o) => o === target).length).toBe(1);

    // Removing the same id again is a no-op that reports false.
    expect(removeRecord(s, id)).toBe(false);
    expect(s.activeCount).toBe(beforeCount - 1);
    expect(s.free.length).toBe(beforeFree + 1);

    // An id that was never issued: false, nothing changes.
    const unknownId = s.idCounter;
    expect(findById(s, unknownId)).toBeNull();
    expect(removeRecord(s, unknownId)).toBe(false);
    expect(s.activeCount).toBe(beforeCount - 1);
    expect(s.free.length).toBe(beforeFree + 1);

    // The stream keeps running cleanly afterwards: conservation holds and
    // the freed record can be handed out again (it gets a fresh id).
    for (let i = 0; i < 500; i++) {
      tick(r, s);
      if (s.activeCount + s.free.length !== STREAM_TUNING.POOL_CAPACITY) {
        throw new Error(`tick ${i}: conservation broken after removal`);
      }
    }
    expect(s.idCounter).toBeGreaterThan(id);
    expect(findById(s, id)).toBeNull();
  });
});

describe("stream hostile classification", () => {
  it("isHostile is true for asteroid/satellite/debris and false for coin/shield/slowmo/repair (all 7 kinds)", () => {
    const table: { kind: Parameters<typeof isHostile>[0]; hostile: boolean }[] = [
      { kind: "asteroid", hostile: true },
      { kind: "satellite", hostile: true },
      { kind: "debris", hostile: true },
      { kind: "coin", hostile: false },
      { kind: "shield", hostile: false },
      { kind: "slowmo", hostile: false },
      { kind: "repair", hostile: false },
    ];
    expect(table.length).toBe(7);
    for (const { kind, hostile } of table) {
      expect(isHostile(kind), `isHostile(${kind})`).toBe(hostile);
    }
  });
});
