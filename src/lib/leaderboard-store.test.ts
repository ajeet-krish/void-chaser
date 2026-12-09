import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./leaderboard-blob", () => ({
  blobConfigured: vi.fn(() => false),
  blobReadRaw: vi.fn(),
  blobWriteCas: vi.fn(),
}));

import type { LeaderboardEntry } from "../game/types";
import type { FileStorePaths } from "./leaderboard-store";
import {
  applySubmission,
  LEADERBOARD_LIMIT,
  LEADERBOARD_NAME_MAX,
  LEADERBOARD_SCORE_MAX,
  normalizeEntries,
} from "./leaderboard-store";

/** Builds a valid entry with sensible defaults so each test only states what it cares about. */
function entry(name: string, score: number, date = "2026-01-01"): LeaderboardEntry {
  return { name, score, date };
}

describe("normalizeEntries hostile input", () => {
  it("returns an empty list for an empty array", () => {
    expect(normalizeEntries([])).toEqual([]);
  });

  it("drops non-object garbage rows", () => {
    const garbage: unknown[] = [null, undefined, 42, "str", [], true, () => undefined];
    expect(normalizeEntries(garbage)).toEqual([]);
  });

  it("drops rows with invalid names", () => {
    const rows: unknown[] = [
      { score: 1, date: "2026-01-01" }, // missing name
      { name: 5, score: 1, date: "2026-01-01" }, // name not a string
      { name: { first: "ace" }, score: 1, date: "2026-01-01" }, // name not a string
      { name: "", score: 1, date: "2026-01-01" }, // empty name
      { name: "   ", score: 1, date: "2026-01-01" }, // empty after trim
      { name: "a".repeat(13), score: 1, date: "2026-01-01" }, // 13 chars after trim
      { name: "a".repeat(13), score: 1, date: "2026-01-01", id: "x" }, // still invalid with an id
    ];
    expect(normalizeEntries(rows)).toEqual([]);
  });

  it("drops rows with invalid scores", () => {
    const rows: unknown[] = [
      { name: "ok", date: "2026-01-01" }, // missing score
      { name: "ok", score: Number.NaN, date: "2026-01-01" },
      { name: "ok", score: Number.POSITIVE_INFINITY, date: "2026-01-01" },
      { name: "ok", score: Number.NEGATIVE_INFINITY, date: "2026-01-01" },
      { name: "ok", score: -1, date: "2026-01-01" },
      { name: "ok", score: LEADERBOARD_SCORE_MAX + 1, date: "2026-01-01" },
      { name: "ok", score: "100", date: "2026-01-01" }, // score not a number
    ];
    expect(normalizeEntries(rows)).toEqual([]);
  });

  it("drops rows with invalid dates", () => {
    const rows: unknown[] = [
      { name: "ok", score: 1 }, // missing date
      { name: "ok", score: 1, date: "" }, // empty date
      { name: "ok", score: 1, date: 123 }, // date not a string
      { name: "ok", score: 1, date: null }, // date not a string
    ];
    expect(normalizeEntries(rows)).toEqual([]);
  });

  it("keeps only the valid rows from a mixed array", () => {
    const rows: unknown[] = [
      null,
      entry("low", 10),
      { name: "bad" },
      entry("high", 90),
      42,
      entry("mid", 50),
      { name: "noDate", score: 70 },
      "junk",
      entry("alsoLow", 5),
    ];
    const out = normalizeEntries(rows);
    expect(out.map((row) => row.name)).toEqual(["high", "mid", "low", "alsoLow"]);
    expect(out).toHaveLength(4);
  });

  it("derives a missing id as name-date-score", () => {
    const [row] = normalizeEntries([{ name: "ace", score: 10, date: "2026-01-01" }]);
    expect(row.id).toBe("ace-2026-01-01-10");
  });

  it("keeps a provided id instead of deriving one", () => {
    const [row] = normalizeEntries([{ id: "custom-id", name: "ace", score: 10, date: "2026-01-01" }]);
    expect(row.id).toBe("custom-id");
  });

  it("trims surrounding whitespace from the name", () => {
    const [row] = normalizeEntries([{ id: "keep", name: "  ace  ", score: 1, date: "2026-01-01" }]);
    expect(row.name).toBe("ace");
  });

  it("floors fractional scores", () => {
    const [row] = normalizeEntries([{ id: "keep", name: "ace", score: 7.9, date: "2026-01-01" }]);
    expect(row.score).toBe(7);
  });

  it("accepts the inclusive score boundaries 0 and the maximum", () => {
    const out = normalizeEntries([
      { name: "zero", score: 0, date: "2026-01-01" },
      { name: "top", score: LEADERBOARD_SCORE_MAX, date: "2026-01-01" },
    ]);
    expect(out.map((row) => row.score)).toEqual([LEADERBOARD_SCORE_MAX, 0]);
  });

  it("accepts a name of exactly the maximum length and rejects one char longer", () => {
    const exact = normalizeEntries([{ name: "a".repeat(LEADERBOARD_NAME_MAX), score: 1, date: "2026-01-01" }]);
    expect(exact).toHaveLength(1);
    const tooLong = normalizeEntries([{ name: "a".repeat(LEADERBOARD_NAME_MAX + 1), score: 1, date: "2026-01-01" }]);
    expect(tooLong).toEqual([]);
  });

  it("accepts a padded name whose raw length exceeds the limit but trims within it", () => {
    const padded = `  ${"a".repeat(LEADERBOARD_NAME_MAX)}  `;
    const out = normalizeEntries([{ name: padded, score: 1, date: "2026-01-01" }]);
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe("a".repeat(LEADERBOARD_NAME_MAX));
  });

  it("truncates shipId to 24 characters and leaves short values alone", () => {
    const out = normalizeEntries([
      { id: "a", name: "ace", score: 1, date: "2026-01-01", shipId: "s".repeat(40) },
      { id: "b", name: "bee", score: 1, date: "2026-01-01", shipId: "short" },
    ]);
    expect(out[0].shipId).toHaveLength(24);
    expect(out[0].shipId).toBe("s".repeat(24));
    expect(out[1].shipId).toBe("short");
  });

  it("truncates galaxy to 32 characters and leaves short values alone", () => {
    const out = normalizeEntries([
      { id: "a", name: "ace", score: 1, date: "2026-01-01", galaxy: "g".repeat(50) },
      { id: "b", name: "bee", score: 1, date: "2026-01-01", galaxy: "vega" },
    ]);
    expect(out[0].galaxy).toHaveLength(32);
    expect(out[0].galaxy).toBe("g".repeat(32));
    expect(out[1].galaxy).toBe("vega");
  });

  it("keeps a row whose shipId is not a string but drops the bad field", () => {
    const out = normalizeEntries([{ id: "a", name: "ace", score: 1, date: "2026-01-01", shipId: 42 }]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("a");
    expect(out[0].shipId).toBeUndefined();
  });

  it("caps the result at the limit and sorts by score descending", () => {
    const rows: unknown[] = [];
    for (let i = 0; i < 15; i += 1) {
      rows.push({ id: `id${i}`, name: `n${i}`, score: i, date: "2026-01-01" });
    }
    const out = normalizeEntries(rows);
    expect(out).toHaveLength(LEADERBOARD_LIMIT);
    expect(out.map((row) => row.score)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
  });

  it("keeps input order for equal scores (stable sort)", () => {
    const out = normalizeEntries([
      { id: "first", name: "a", score: 50, date: "2026-01-01" },
      { id: "second", name: "b", score: 50, date: "2026-01-01" },
      { id: "third", name: "c", score: 50, date: "2026-01-01" },
    ]);
    expect(out.map((row) => row.id)).toEqual(["first", "second", "third"]);
  });
});

const BOARD_SCORES = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10];

/** Ten already ranked entries, highest score first. */
function board(): LeaderboardEntry[] {
  return BOARD_SCORES.map((score, index) => ({
    id: `p${index}`,
    name: `player${index}`,
    score,
    date: "2026-01-01",
  }));
}

describe("applySubmission ranking semantics", () => {
  it("gives rank 1 and saved true to the first entry on an empty board", () => {
    const result = applySubmission([], { id: "new", name: "rookie", score: 5, date: "2026-01-02" });
    expect(result.saved).toBe(true);
    expect(result.rank).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].id).toBe("new");
  });

  it("rejects an entry below all ten existing scores without changing the board", () => {
    const current = board();
    const result = applySubmission(current, { id: "low", name: "low", score: 5, date: "2026-01-02" });
    expect(result.saved).toBe(false);
    expect(result.rank).toBeNull();
    expect(result.entries).toHaveLength(10);
    expect(result.entries.some((row) => row.id === "low")).toBe(false);
    expect(result.entries.map((row) => row.score)).toEqual(BOARD_SCORES);
    expect(current).toHaveLength(10);
  });

  it("keeps the already present entry ahead of a new entry with the same score", () => {
    const current = board();
    const result = applySubmission(current, { id: "tie", name: "tie", score: 90, date: "2026-01-02" });
    expect(result.saved).toBe(true);
    expect(result.rank).toBe(3);
    expect(result.entries[1].id).toBe("p1");
    expect(result.entries[1].score).toBe(90);
    expect(result.entries[2].id).toBe("tie");
    expect(result.entries[2].score).toBe(90);
  });

  it("excludes the new entry when it ties with the lowest entry at the cutoff", () => {
    const current = board();
    const result = applySubmission(current, { id: "cut", name: "cut", score: 10, date: "2026-01-02" });
    expect(result.saved).toBe(false);
    expect(result.rank).toBeNull();
    expect(result.entries.map((row) => row.id)).toEqual(current.map((row) => row.id));
  });

  it("caps the board at ten entries when the new entry ranks first", () => {
    const current = board();
    const result = applySubmission(current, { id: "top", name: "top", score: 500, date: "2026-01-02" });
    expect(result.rank).toBe(1);
    expect(result.saved).toBe(true);
    expect(result.entries).toHaveLength(LEADERBOARD_LIMIT);
    expect(result.entries[0].id).toBe("top");
    expect(result.entries.some((row) => row.id === "p9")).toBe(false);
  });

  it("computes the one based rank when the entry lands in the middle", () => {
    const current = board();
    const result = applySubmission(current, { id: "mid", name: "mid", score: 55, date: "2026-01-02" });
    expect(result.saved).toBe(true);
    expect(result.rank).toBe(6);
    expect(result.entries).toHaveLength(LEADERBOARD_LIMIT);
    expect(result.entries[5].id).toBe("mid");
  });

  it("does not mutate the current array passed in", () => {
    const current = board();
    const snapshot = current.map((row) => ({ ...row }));
    applySubmission(current, { id: "new", name: "new", score: 500, date: "2026-01-02" });
    expect(current).toHaveLength(10);
    expect(current).toEqual(snapshot);
    expect(current.some((row) => row.id === "new")).toBe(false);
  });
});

describe("file round trip with injected temp paths", () => {
  const sampleEntries: LeaderboardEntry[] = [
    {
      id: "ace-2026-01-01-900",
      name: "ace",
      score: 900,
      shipId: "falcon",
      galaxy: "andromeda",
      date: "2026-01-01",
    },
    { id: "bea-2026-01-01-700", name: "bea", score: 700, date: "2026-01-01" },
    { id: "cyd-2026-01-02-500", name: "cyd", score: 500, shipId: "orca", galaxy: "vega", date: "2026-01-02" },
  ];

  let dir: string;
  let paths: FileStorePaths;
  let store: typeof import("./leaderboard-store");

  beforeAll(() => {
    dir = join(tmpdir(), "vc-test-" + randomUUID());
    mkdirSync(dir, { recursive: true });
    paths = {
      dataPath: join(dir, "leaderboard.json"),
      tmpPath: join(dir, "leaderboard.tmp"),
    };
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    // Fresh module instance per test so memoryEntries never bleeds between assertions.
    vi.resetModules();
    store = await import("./leaderboard-store");
    rmSync(paths.dataPath, { force: true });
    rmSync(paths.tmpPath, { force: true });
  });

  it("writes a JSON array on disk that equals the submitted entries", async () => {
    await store.writeGlobalLeaderboard(sampleEntries, paths);
    const raw = readFileSync(paths.dataPath, "utf8");
    expect(JSON.parse(raw)).toEqual(sampleEntries);
  });

  it("reads the entries back after a write", async () => {
    await store.writeGlobalLeaderboard(sampleEntries, paths);
    const read = await store.readGlobalLeaderboard(paths);
    expect(read).toEqual(sampleEntries);
  });

  it("reads straight from disk when the module cache is empty", async () => {
    writeFileSync(paths.dataPath, JSON.stringify(sampleEntries));
    const read = await store.readGlobalLeaderboard(paths);
    expect(read).toEqual(sampleEntries);
  });

  it("returns an empty list when neither the data file nor the temp file exists", async () => {
    expect(existsSync(paths.dataPath)).toBe(false);
    expect(existsSync(paths.tmpPath)).toBe(false);
    expect(await store.readGlobalLeaderboard(paths)).toEqual([]);
  });

  it("keeps serving the cached list even if the file changes on disk", async () => {
    await store.writeGlobalLeaderboard(sampleEntries, paths);
    writeFileSync(paths.dataPath, JSON.stringify([entry("fresh", 42)]));
    const read = await store.readGlobalLeaderboard(paths);
    expect(read).toEqual(sampleEntries);
  });

  it("refreshes the cache on every write", async () => {
    await store.writeGlobalLeaderboard(sampleEntries, paths);
    const next = [entry("second", 999)];
    await store.writeGlobalLeaderboard(next, paths);
    expect(await store.readGlobalLeaderboard(paths)).toEqual(next);
    expect(JSON.parse(readFileSync(paths.dataPath, "utf8"))).toEqual(next);
  });

  it("leaves no temp file behind after an atomic write", async () => {
    await store.writeGlobalLeaderboard(sampleEntries, paths);
    expect(existsSync(paths.tmpPath)).toBe(false);
    expect(existsSync(`${paths.dataPath}.tmp`)).toBe(false);
    expect(existsSync(paths.dataPath)).toBe(true);
  });
});
