// Phase 5.3 best-score persistence for the endless runner. score.ts keeps a
// module-level session-memory best that only ever grows, so each test calls
// freshScore() (vi.resetModules + dynamic import) to get pristine module
// state. score.ts reads the global localStorage at call time, so tests stub
// it with vi.stubGlobal and unstub in afterEach; the environment is node,
// where no real localStorage exists.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ScoreModule = typeof import("./score");

const BEST_KEY = "starfarer:bestScore";

/** Minimal in-memory Storage stand-in with call recording. */
interface StorageStub {
  data: Map<string, string>;
  getItemCalls: string[];
  setItemCalls: Array<[string, string]>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function makeStorage(initial?: Record<string, string>): StorageStub {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  const stub: StorageStub = {
    data,
    getItemCalls: [],
    setItemCalls: [],
    getItem(key: string): string | null {
      stub.getItemCalls.push(key);
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key: string, value: string): void {
      stub.setItemCalls.push([key, value]);
      data.set(key, value);
    },
  };
  return stub;
}

/** Fresh score module instance: the session-memory best is module state. */
async function freshScore(): Promise<ScoreModule> {
  vi.resetModules();
  return await import("./score");
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("score formula", () => {
  it("scoreFor is floor(distance) + 10 * coins", async () => {
    const { scoreFor } = await freshScore();
    expect(scoreFor(0, 0)).toBe(0);
    expect(scoreFor(123.9, 4)).toBe(123 + 40);
    expect(scoreFor(10, 0)).toBe(10);
    expect(scoreFor(10.999, 0)).toBe(10);
    // Floor semantics (the sim never drives distance negative).
    expect(scoreFor(-0.5, 0)).toBe(-1);
  });

  it("scoreFor treats non-finite distance or coins as 0 instead of returning NaN", async () => {
    const { scoreFor } = await freshScore();
    expect(Number.isFinite(scoreFor(NaN, 3))).toBe(true);
    expect(scoreFor(NaN, 3)).toBe(30);
    expect(scoreFor(100, NaN)).toBe(100);
    expect(scoreFor(Infinity, Infinity)).toBe(0);
    expect(scoreFor(-Infinity, 0)).toBe(0);
    expect(scoreFor(1000.5, Infinity)).toBe(1000);
  });
});

describe("score persistence round trip", () => {
  it("saveBest persists under starfarer:bestScore and loadBest reads it back", async () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);
    const score = await freshScore();

    // Empty storage: nothing stored, nothing in memory yet.
    expect(score.loadBest()).toBe(0);
    expect(score.memoryBest()).toBe(0);

    score.saveBest(420);
    expect(score.memoryBest()).toBe(420);
    expect(storage.setItemCalls).toEqual([[BEST_KEY, "420"]]);

    // A fresh module instance hydrates from storage (round trip).
    const reloaded = await freshScore();
    expect(reloaded.loadBest()).toBe(420);
    expect(reloaded.memoryBest()).toBe(420);
    expect(storage.getItemCalls).toContain(BEST_KEY);

    // Monotonic: a lower score never regresses the record.
    reloaded.saveBest(419);
    expect(reloaded.memoryBest()).toBe(420);
    expect(storage.data.get(BEST_KEY)).toBe("420");

    // A higher score persists and reloads.
    reloaded.saveBest(421);
    expect(reloaded.memoryBest()).toBe(421);
    expect(storage.data.get(BEST_KEY)).toBe("421");
    expect(await freshScore().then((m) => m.loadBest())).toBe(421);
  });
});

describe("score input validation", () => {
  it("saveBest ignores NaN, negative, infinite and non-number payloads", async () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);
    const score = await freshScore();

    score.saveBest(NaN);
    score.saveBest(-5);
    score.saveBest(Infinity);
    score.saveBest(-Infinity);
    score.saveBest("999" as unknown as number);
    score.saveBest(null as unknown as number);
    expect(score.memoryBest()).toBe(0);
    expect(storage.setItemCalls).toEqual([]);

    // A valid save still works afterwards.
    score.saveBest(100);
    expect(score.memoryBest()).toBe(100);
    expect(storage.setItemCalls).toEqual([[BEST_KEY, "100"]]);

    // Equal or lower values are ignored as well.
    score.saveBest(100);
    score.saveBest(99);
    score.saveBest("101" as unknown as number);
    expect(score.memoryBest()).toBe(100);
    expect(storage.setItemCalls.length).toBe(1);
  });

  it("loadBest returns 0 for missing, malformed or out-of-range stored values", async () => {
    const storage = makeStorage();
    vi.stubGlobal("localStorage", storage);
    const score = await freshScore();

    // Missing key.
    expect(score.loadBest()).toBe(0);

    const rejected: Array<[string, string]> = [
      ["empty string", ""],
      ["NaN literal", "NaN"],
      ["negative number", "-5"],
      ["non-number string", '"abc"'],
      ["boolean", "true"],
      ["null", "null"],
      ["array", "[1,2]"],
      ["infinite number", "1e999"],
    ];
    for (const [label, raw] of rejected) {
      storage.data.set(BEST_KEY, raw);
      expect(score.loadBest(), `stored ${label} (${raw}) must be rejected`).toBe(0);
      expect(score.memoryBest(), `${label} must not reach memory`).toBe(0);
    }

    // A valid value is accepted and remembered.
    storage.data.set(BEST_KEY, "750");
    expect(score.loadBest()).toBe(750);
    expect(score.memoryBest()).toBe(750);

    // A later malformed value degrades to the session-memory fallback
    // instead of clobbering the known best with 0.
    storage.data.set(BEST_KEY, "garbage");
    expect(score.loadBest()).toBe(750);
    expect(score.memoryBest()).toBe(750);
  });
});

describe("score storage failure (private mode)", () => {
  it("when setItem throws, saveBest still updates memoryBest and loadBest degrades to memory without throwing", async () => {
    vi.stubGlobal("localStorage", {
      getItem(): string {
        throw new Error("SecurityError: localStorage is disabled");
      },
      setItem(): void {
        throw new Error("SecurityError: localStorage is disabled");
      },
    });
    const score = await freshScore();

    expect(() => score.loadBest()).not.toThrow();
    expect(score.loadBest()).toBe(0);

    expect(() => score.saveBest(999)).not.toThrow();
    expect(score.memoryBest()).toBe(999);
    expect(() => score.loadBest()).not.toThrow();
    expect(score.loadBest(), "loadBest must fall back to session memory").toBe(999);

    // The record still refuses regressions while storage is down.
    score.saveBest(500);
    expect(score.memoryBest()).toBe(999);
  });

  it("setItem throws while getItem still works and returns nothing: memory is the source", async () => {
    const storage = makeStorage();
    const setAttempts: Array<[string, string]> = [];
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.getItem(key),
      setItem: (key: string, value: string): void => {
        setAttempts.push([key, value]);
        throw new Error("QuotaExceededError");
      },
    });
    const score = await freshScore();

    expect(() => score.saveBest(640)).not.toThrow();
    expect(score.memoryBest()).toBe(640);
    expect(setAttempts, "the failing write must be attempted exactly once").toEqual([
      [BEST_KEY, "640"],
    ]);

    // Storage still holds nothing, so loadBest returns the in-memory best.
    expect(() => score.loadBest()).not.toThrow();
    expect(score.loadBest()).toBe(640);
  });
});
