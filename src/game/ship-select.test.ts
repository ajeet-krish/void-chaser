// Tests for the fleet picker state (src/game/ship-select.ts).
//
// ship-select.ts keeps module-level singleton state (selectedId, hydrated flag,
// listener set), so every test starts from a pristine instance via freshShip()
// (vi.resetModules + dynamic import), the same isolation pattern score.test.ts
// and run-stats.test.ts use. The vitest environment is node, where neither
// window nor localStorage exists, and hydrate()/persist() guard on BOTH
// globals, so tests stub them with vi.stubGlobal and unstub in afterEach (the
// score.test.ts pattern; score.ts only checks localStorage, but ship-select.ts
// additionally requires window, so both are stubbed here). The storage key is
// module-private, so the tests pin the contract literal "voidchaser:ship".
// ship-select stores a plain string id (not JSON), so corruption here means an
// id that is not in SHIP_FLEET.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ShipSelectModule = typeof import("./ship-select");

const SHIP_STORAGE_KEY = "voidchaser:ship";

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

/**
 * Stubs the two globals ship-select.ts checks before hydrating or persisting.
 * window can be a bare object: nothing in ship-select.ts reads it beyond
 * `typeof window === "undefined"`.
 */
function stubBrowser(storage: StorageStub): void {
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", {});
}

/** Fresh module instance: selectedId, hydrated and listeners are module state. */
async function freshShip(): Promise<ShipSelectModule> {
  vi.resetModules();
  return await import("./ship-select");
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// 1. Defaults and corrupt storage
// ---------------------------------------------------------------------------
describe("getSelectedShip defaults", () => {
  it("SHIP_FLEET pins the seven picker ids in order and DEFAULT_SHIP_ID is frog", async () => {
    const mod = await freshShip();
    expect(mod.SHIP_FLEET).toHaveLength(7);
    expect(mod.SHIP_FLEET.map((ship) => ship.id)).toEqual([
      "frog",
      "redpanda",
      "flamingo",
      "bee",
      "liz",
      "liz-2",
      "xwing",
    ]);
    expect(mod.DEFAULT_SHIP_ID).toBe("frog");
  });

  it("returns the frog entry when storage is empty", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();
    const ship = mod.getSelectedShip();
    expect(ship.id).toBe("frog");
    expect(ship.name).toBe("Finn the Frog");
    expect(ship).toBe(mod.SHIP_FLEET[0]);
    // hydrate() really consulted the storage key before falling back.
    expect(storage.getItemCalls).toContain(SHIP_STORAGE_KEY);
  });

  it("falls back to the default when the stored id is corrupt (not in SHIP_FLEET)", async () => {
    const storage = makeStorage({ [SHIP_STORAGE_KEY]: "nope" });
    stubBrowser(storage);
    const mod = await freshShip();
    expect(mod.getSelectedShip()).toBe(mod.SHIP_FLEET[0]);
    expect(mod.getSelectedShip().id).toBe(mod.DEFAULT_SHIP_ID);
    // A corrupt read must not rewrite storage.
    expect(storage.setItemCalls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 2. setSelectedShip persistence and validation
// ---------------------------------------------------------------------------
describe("setSelectedShip persistence", () => {
  it("persists a valid id under voidchaser:ship and getSelectedShip reflects it", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();

    mod.setSelectedShip("xwing");
    expect(storage.setItemCalls).toEqual([[SHIP_STORAGE_KEY, "xwing"]]);
    expect(storage.data.get(SHIP_STORAGE_KEY)).toBe("xwing");
    expect(mod.getSelectedShip().id).toBe("xwing");
    expect(mod.getSelectedShip()).toBe(mod.SHIP_FLEET[6]);

    // Round trip: a fresh module instance hydrates the persisted id.
    const reloaded = await freshShip();
    expect(reloaded.getSelectedShip().id).toBe("xwing");
    expect(reloaded.getSelectedShip()).toBe(reloaded.SHIP_FLEET[6]);
  });

  it("ignores an unknown id: selection stays default and storage is untouched", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();

    mod.setSelectedShip("bogus");
    expect(mod.getSelectedShip().id).toBe("frog");
    expect(mod.getSelectedShip()).toBe(mod.SHIP_FLEET[0]);
    expect(storage.setItemCalls).toEqual([]);
    expect(storage.data.has(SHIP_STORAGE_KEY)).toBe(false);
  });

  it("re-selecting the current id is a no-op: no storage write", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();

    mod.setSelectedShip("frog"); // already the default selection
    expect(storage.setItemCalls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 3. shipSnapshot reference stability (getSyncExternalStore contract)
// ---------------------------------------------------------------------------
describe("shipSnapshot reference stability", () => {
  it("returns the same object across calls while the selection is unchanged", async () => {
    stubBrowser(makeStorage());
    const mod = await freshShip();
    const first = mod.shipSnapshot();
    const second = mod.shipSnapshot();
    expect(Object.is(first, second)).toBe(true);
    // getSelectedShip and shipSnapshot agree by reference, not just by value.
    expect(Object.is(first, mod.getSelectedShip())).toBe(true);
  });

  it("returns the SHIP_FLEET entry itself, never a copy, and follows the selection", async () => {
    stubBrowser(makeStorage());
    const mod = await freshShip();
    expect(mod.shipSnapshot()).toBe(mod.SHIP_FLEET[0]);

    mod.setSelectedShip("bee");
    expect(mod.shipSnapshot()).toBe(mod.SHIP_FLEET[3]);
    expect(Object.is(mod.shipSnapshot(), mod.shipSnapshot())).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 4. cycleShip wraparound with persistence
// ---------------------------------------------------------------------------
describe("cycleShip wraparound", () => {
  it("cycleShip(1) from the last entry wraps to the first and persists", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();
    mod.setSelectedShip("xwing"); // last entry
    expect(storage.data.get(SHIP_STORAGE_KEY)).toBe("xwing");

    const next = mod.cycleShip(1);
    expect(next).toBe(mod.SHIP_FLEET[0]);
    expect(next.id).toBe("frog");
    expect(storage.data.get(SHIP_STORAGE_KEY)).toBe("frog");
    expect(mod.shipSnapshot()).toBe(next);
  });

  it("cycleShip(-1) from the first entry wraps to the last and persists", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();

    const next = mod.cycleShip(-1);
    expect(next).toBe(mod.SHIP_FLEET[6]);
    expect(next.id).toBe("xwing");
    expect(storage.data.get(SHIP_STORAGE_KEY)).toBe("xwing");
    expect(mod.getSelectedShip()).toBe(next);
  });

  it("seven forward cycles walk the whole fleet in order and land back on frog", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();

    const order: string[] = [mod.getSelectedShip().id];
    for (let i = 0; i < 7; i += 1) {
      order.push(mod.cycleShip(1).id);
    }
    expect(order).toEqual([
      "frog",
      "redpanda",
      "flamingo",
      "bee",
      "liz",
      "liz-2",
      "xwing",
      "frog",
    ]);
    expect(new Set(order).size).toBe(7);
    expect(storage.data.get(SHIP_STORAGE_KEY)).toBe("frog");
  });
});

// ---------------------------------------------------------------------------
// 5. subscribeShip emit semantics
// ---------------------------------------------------------------------------
describe("subscribeShip", () => {
  it("listener fires on change, not on a no-op re-select, and stops after unsubscribe", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshShip();
    const listener = vi.fn();
    const unsubscribe = mod.subscribeShip(listener);

    mod.setSelectedShip("bee");
    expect(listener).toHaveBeenCalledTimes(1);

    // Same id again: no change, so no emit.
    mod.setSelectedShip("bee");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    mod.setSelectedShip("liz");
    expect(listener).toHaveBeenCalledTimes(1);
    // The selection itself still moved; only the listener was detached.
    expect(mod.getSelectedShip().id).toBe("liz");
  });
});
