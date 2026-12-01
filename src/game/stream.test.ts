// Phase 5.2 stream invariants: determinism, passability, first-hazard
// distance, two-block discipline, spacing bounds, pool bounds, despawn and
// reset. The stream is a module singleton, so every test reseeds it first
// and drives it with fixed dt = 0.05 s steps in the order the scene rig
// uses: stepRunner first (which grows distance), then advanceStream.
import { beforeEach, describe, expect, it } from "vitest";
import {
  STREAM_TUNING,
  activeObstacles,
  advanceStream,
  getStream,
  resetStream,
} from "./stream";
import { createRunner, stepRunner } from "./runner";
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
    for (let i = 0; i < 4000; i++) {
      stepRunner(r, DT, IDLE);
      const before = s.nextRowDistance;
      advanceStream(s, r);
      if (s.nextRowDistance !== before) rows.push(before);
    }

    expect(rows.length).toBeGreaterThan(100);
    expect(rows[0]).toBe(STREAM_TUNING.FIRST_HAZARD_DISTANCE);

    const deltas: number[] = [];
    for (let i = 1; i < rows.length; i++) deltas.push(rows[i] - rows[i - 1]);

    // deltas[0] spans the first advanceStream, which fills the horizon
    // atomically (rows at 40, ~56, ~72, ~88 inside one call), so it covers
    // several real gaps at once. It is exempt alongside the 0 to 40 pre-roll
    // (which never enters this list because rows start at 40). Every later
    // delta is exactly one generated gap.
    const gapViolations: string[] = [];
    for (let i = 1; i < deltas.length; i++) {
      const g = deltas[i];
      if (g < STREAM_TUNING.GAP_MIN - 1e-9 || g > STREAM_TUNING.GAP_MAX + 1e-9) {
        gapViolations.push(`gap ${i} = ${g} (${rows[i]} to ${rows[i + 1]})`);
      }
    }
    expect(gapViolations).toEqual([]);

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
  it("10,000 ticks keep live rows <= 16 and the free list conserved", () => {
    resetStream(SCRIPT_SEED);
    const s = getStream();
    const r = createRunner();
    let maxLive = 0;
    const capViolations: string[] = [];
    const conservationViolations: string[] = [];
    const overSixteen: number[] = [];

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
      if (s.activeCount > 16) overSixteen.push(i);
      if (s.activeCount > maxLive) maxLive = s.activeCount;
    }

    expect(capViolations).toEqual([]);
    expect(conservationViolations).toEqual([]);
    expect(overSixteen).toEqual([]);
    expect(maxLive).toBeLessThanOrEqual(16);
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
