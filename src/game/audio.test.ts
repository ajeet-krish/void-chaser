// Tests for the persistent music state (src/game/audio.ts).
//
// audio.ts keeps module-level singleton state (snapshot, listener set, the
// lazy HTMLAudioElement, hydration flag, gesture/visibility bind flags), so
// every test starts from a pristine instance via freshAudio() (vi.resetModules
// + dynamic import), the same isolation pattern score.test.ts uses. The vitest
// environment is node: hydrate()/persist() guard on BOTH window and
// localStorage, and startMusic()/getAudio() additionally need an Audio
// constructor plus a document with addEventListener, so tests stub those
// globals with vi.stubGlobal and unstub in afterEach (the score.test.ts
// pattern; score.ts only checks localStorage, but audio.ts also requires
// window). startMusic() is exercised rather than skipped: the element and all
// listeners are reached through stubbed Audio/window/document objects, which
// is enough to prove idempotent binding, gesture retry and visibility
// pause/resume. The storage key and default volume are module-private, so the
// tests pin the contract literals "voidchaser:music" and 0.55.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AudioModule = typeof import("./audio");

const MUSIC_STORAGE_KEY = "voidchaser:music";
const DEFAULT_VOLUME = 0.55;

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
 * Stubs the two globals audio.ts checks before hydrating or persisting.
 * window can be a bare object for the pure state paths: persist/hydrate only
 * typeof-check it, and no element is created without startMusic/getAudio.
 */
function stubBrowser(storage: StorageStub): void {
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", {});
}

/** Fresh module instance: snapshot, listeners, element and flags are module state. */
async function freshAudio(): Promise<AudioModule> {
  vi.resetModules();
  return await import("./audio");
}

// ---------------------------------------------------------------------------
// Playback environment for startMusic: fake Audio element plus listener
// recording on window and document.
// ---------------------------------------------------------------------------

/** Fake HTMLAudioElement recording calls; the play() outcome is switchable. */
interface FakeAudioElement {
  src: string;
  loop: boolean;
  volume: number;
  paused: boolean;
  playCalls: number;
  pauseCalls: number;
  playResolves: boolean;
  play(): Promise<void>;
  pause(): void;
}

interface PlaybackEnv {
  elements: FakeAudioElement[];
  windowEvents: string[];
  windowRemovals: string[];
  documentEvents: string[];
  windowHandlerCount(type: string): number;
  fireWindow(type: string): void;
  fireDocument(type: string): void;
  setHidden(hidden: boolean): void;
}

/**
 * Stubs Audio, window (with listener recording), document (with hidden state)
 * and localStorage so startMusic() can run in the node environment. The fake
 * element is constructed by `new Audio(src)`: a constructor-style function
 * that returns the element object, which `new` honours.
 */
function stubPlayback(playResolves: boolean, storage: StorageStub = makeStorage()): PlaybackEnv {
  const elements: FakeAudioElement[] = [];
  const windowHandlers = new Map<string, Array<() => void>>();
  const documentHandlers = new Map<string, Array<() => void>>();

  function FakeAudio(this: unknown, src: string): FakeAudioElement {
    const element: FakeAudioElement = {
      src,
      loop: false,
      volume: 1,
      paused: true,
      playCalls: 0,
      pauseCalls: 0,
      playResolves,
      play(): Promise<void> {
        element.playCalls += 1;
        element.paused = !element.playResolves;
        return element.playResolves
          ? Promise.resolve()
          : Promise.reject(new Error("NotAllowedError"));
      },
      pause(): void {
        element.pauseCalls += 1;
        element.paused = true;
      },
    };
    elements.push(element);
    return element;
  }

  function bind(
    store: Map<string, Array<() => void>>,
    record: string[],
    type: string,
    handler: () => void
  ): void {
    record.push(type);
    const list = store.get(type) ?? [];
    list.push(handler);
    store.set(type, list);
  }

  function unbind(store: Map<string, Array<() => void>>, record: string[], type: string, handler: () => void): void {
    record.push(type);
    const list = store.get(type) ?? [];
    store.set(
      type,
      list.filter((existing) => existing !== handler)
    );
  }

  const windowStub = {
    addEventListener(type: string, handler: () => void): void {
      bind(windowHandlers, env.windowEvents, type, handler);
    },
    removeEventListener(type: string, handler: () => void): void {
      unbind(windowHandlers, env.windowRemovals, type, handler);
    },
  };

  const documentStub = {
    hidden: false,
    addEventListener(type: string, handler: () => void): void {
      bind(documentHandlers, env.documentEvents, type, handler);
    },
    removeEventListener(type: string, handler: () => void): void {
      const list = documentHandlers.get(type) ?? [];
      documentHandlers.set(
        type,
        list.filter((existing) => existing !== handler)
      );
    },
  };

  const env: PlaybackEnv = {
    elements,
    windowEvents: [],
    windowRemovals: [],
    documentEvents: [],
    windowHandlerCount(type: string): number {
      return (windowHandlers.get(type) ?? []).length;
    },
    fireWindow(type: string): void {
      for (const handler of [...(windowHandlers.get(type) ?? [])]) {
        handler();
      }
    },
    fireDocument(type: string): void {
      for (const handler of [...(documentHandlers.get(type) ?? [])]) {
        handler();
      }
    },
    setHidden(hidden: boolean): void {
      documentStub.hidden = hidden;
    },
  };

  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("window", windowStub);
  vi.stubGlobal("document", documentStub);
  vi.stubGlobal("localStorage", storage);
  return env;
}

/** Drain the macrotask queue so play().then/.catch chains settle. */
async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// 1. musicSnapshot defaults and hydration
// ---------------------------------------------------------------------------
describe("musicSnapshot defaults and hydration", () => {
  it("reports volume 0.55 and muted false when storage is empty", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();
    expect(mod.musicSnapshot()).toEqual({ volume: DEFAULT_VOLUME, muted: false });
    // hydrate() really consulted the storage key before keeping the defaults.
    expect(storage.getItemCalls).toContain(MUSIC_STORAGE_KEY);
  });

  it("hydrates volume and mute from a valid persisted payload", async () => {
    const storage = makeStorage({
      [MUSIC_STORAGE_KEY]: JSON.stringify({ volume: 0.8, muted: true }),
    });
    stubBrowser(storage);
    const mod = await freshAudio();
    expect(mod.musicSnapshot()).toEqual({ volume: 0.8, muted: true });
  });

  it("clamps a persisted out-of-range volume into 0..1 on hydrate", async () => {
    const storage = makeStorage({
      [MUSIC_STORAGE_KEY]: JSON.stringify({ volume: 2, muted: false }),
    });
    stubBrowser(storage);
    const mod = await freshAudio();
    expect(mod.musicSnapshot()).toEqual({ volume: 1, muted: false });
  });
});

// ---------------------------------------------------------------------------
// 2. setMusicVolume: clamping, non-finite guard, persistence
// ---------------------------------------------------------------------------
describe("setMusicVolume", () => {
  it("clamps input above 1 to 1 and persists the JSON snapshot under voidchaser:music", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();

    mod.setMusicVolume(2);
    expect(mod.musicSnapshot()).toEqual({ volume: 1, muted: false });
    expect(storage.setItemCalls).toHaveLength(1);
    const [key, raw] = storage.setItemCalls[0];
    expect(key).toBe(MUSIC_STORAGE_KEY);
    expect(JSON.parse(raw)).toEqual({ volume: 1, muted: false });
  });

  it("clamps input below 0 to 0 and persists the JSON snapshot", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();

    mod.setMusicVolume(-1);
    expect(mod.musicSnapshot()).toEqual({ volume: 0, muted: false });
    expect(storage.setItemCalls).toHaveLength(1);
    expect(JSON.parse(storage.setItemCalls[0][1])).toEqual({
      volume: 0,
      muted: false,
    });
    expect(storage.data.get(MUSIC_STORAGE_KEY)).toBe(
      JSON.stringify({ volume: 0, muted: false })
    );
  });

  it("ignores non-finite input: NaN and +/-Infinity leave state and storage untouched", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();
    const before = mod.musicSnapshot();

    mod.setMusicVolume(Number.NaN);
    mod.setMusicVolume(Number.POSITIVE_INFINITY);
    mod.setMusicVolume(Number.NEGATIVE_INFINITY);
    expect(Object.is(mod.musicSnapshot(), before)).toBe(true);
    expect(mod.musicSnapshot()).toEqual({ volume: DEFAULT_VOLUME, muted: false });
    expect(storage.setItemCalls).toEqual([]);
  });

  it("setting the current volume is a no-op: no new snapshot reference, no write", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();
    const before = mod.musicSnapshot();

    mod.setMusicVolume(DEFAULT_VOLUME);
    expect(Object.is(mod.musicSnapshot(), before)).toBe(true);
    expect(storage.setItemCalls).toEqual([]);
  });

  it("round trip: a fresh module instance re-hydrates the persisted volume", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();
    mod.setMusicVolume(0.8);
    expect(storage.data.get(MUSIC_STORAGE_KEY)).toBe(
      JSON.stringify({ volume: 0.8, muted: false })
    );

    const reloaded = await freshAudio();
    expect(reloaded.musicSnapshot()).toEqual({ volume: 0.8, muted: false });
  });
});

// ---------------------------------------------------------------------------
// 3. toggleMusicMute: flip, persist, snapshot reference semantics
// ---------------------------------------------------------------------------
describe("toggleMusicMute", () => {
  it("flips muted and persists the JSON snapshot", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();

    mod.toggleMusicMute();
    expect(mod.musicSnapshot()).toEqual({ volume: DEFAULT_VOLUME, muted: true });
    expect(JSON.parse(storage.data.get(MUSIC_STORAGE_KEY) as string)).toEqual({
      volume: DEFAULT_VOLUME,
      muted: true,
    });

    mod.toggleMusicMute();
    expect(mod.musicSnapshot()).toEqual({ volume: DEFAULT_VOLUME, muted: false });
    expect(JSON.parse(storage.data.get(MUSIC_STORAGE_KEY) as string)).toEqual({
      volume: DEFAULT_VOLUME,
      muted: false,
    });
  });

  it("returns a new snapshot reference on a flip and keeps it stable between flips", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();

    const first = mod.musicSnapshot();
    expect(Object.is(mod.musicSnapshot(), first)).toBe(true);

    mod.toggleMusicMute();
    const second = mod.musicSnapshot();
    expect(Object.is(first, second)).toBe(false);
    expect(Object.is(mod.musicSnapshot(), second)).toBe(true);
    expect(second).toEqual({ volume: DEFAULT_VOLUME, muted: true });
  });
});

// ---------------------------------------------------------------------------
// 4. Corrupt storage: malformed JSON and wrong-shape payloads
// ---------------------------------------------------------------------------
describe("corrupt storage", () => {
  it("malformed JSON payloads fall back to the defaults", async () => {
    const rejected: Array<[string, string]> = [
      ["truncated object", "{oops"],
      ["bare number", "0.55"],
      ["null literal", "null"],
      ["empty string", ""],
    ];
    for (const [label, raw] of rejected) {
      const storage = makeStorage({ [MUSIC_STORAGE_KEY]: raw });
      stubBrowser(storage);
      const mod = await freshAudio();
      expect(
        mod.musicSnapshot(),
        `stored ${label} (${raw}) must be rejected`
      ).toEqual({ volume: DEFAULT_VOLUME, muted: false });
      expect(storage.setItemCalls, `${label} must not be written back`).toEqual([]);
    }
  });

  it("wrong-shape payloads fall back to the defaults", async () => {
    const rejected: Array<[string, string]> = [
      ["string volume and muted", '{"volume":"x","muted":"yes"}'],
      ["string muted", '{"volume":0.5,"muted":"true"}'],
      ["missing muted", '{"volume":0.5}'],
      ["array payload", "[0.55,false]"],
      ["non-finite volume", '{"volume":1e999,"muted":false}'],
    ];
    for (const [label, raw] of rejected) {
      const storage = makeStorage({ [MUSIC_STORAGE_KEY]: raw });
      stubBrowser(storage);
      const mod = await freshAudio();
      expect(
        mod.musicSnapshot(),
        `stored ${label} (${raw}) must be rejected`
      ).toEqual({ volume: DEFAULT_VOLUME, muted: false });
      expect(storage.setItemCalls, `${label} must not be written back`).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------
// 5. subscribeMusic emit semantics
// ---------------------------------------------------------------------------
describe("subscribeMusic", () => {
  it("fires on volume and mute changes, not on no-ops, and stops after unsubscribe", async () => {
    const storage = makeStorage();
    stubBrowser(storage);
    const mod = await freshAudio();
    const listener = vi.fn();
    const unsubscribe = mod.subscribeMusic(listener);

    mod.setMusicVolume(0.8);
    expect(listener).toHaveBeenCalledTimes(1);

    // Same value again: no change, so no emit.
    mod.setMusicVolume(0.8);
    expect(listener).toHaveBeenCalledTimes(1);

    mod.toggleMusicMute();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    mod.setMusicVolume(0.2);
    expect(listener).toHaveBeenCalledTimes(2);
    // The state itself still moved; only the listener was detached.
    expect(mod.musicSnapshot()).toEqual({ volume: 0.2, muted: true });
  });
});

// ---------------------------------------------------------------------------
// 6. startMusic: idempotent binding, gesture retry, visibility pause/resume
// ---------------------------------------------------------------------------
describe("startMusic", () => {
  it("binds the visibility listener once and reuses one audio element across calls", async () => {
    const env = stubPlayback(true);
    const mod = await freshAudio();

    mod.startMusic();
    await flush();
    mod.startMusic();
    await flush();

    expect(env.documentEvents).toEqual(["visibilitychange"]);
    expect(env.elements).toHaveLength(1);
    expect(env.elements[0].loop).toBe(true);
    expect(env.elements[0].volume).toBe(DEFAULT_VOLUME);
    // play() is attempted per call (that is the point of a retry), but no
    // gesture listener pair is bound because autoplay succeeded.
    expect(env.elements[0].playCalls).toBe(2);
    expect(env.windowEvents).toEqual([]);
  });

  it("binds the gesture retry pair at most once while autoplay stays blocked, then unbinds on success", async () => {
    const env = stubPlayback(false);
    const mod = await freshAudio();

    mod.startMusic();
    await flush();
    mod.startMusic();
    await flush();

    // Two blocked starts, exactly one pointerdown/keydown pair.
    expect(env.windowEvents.filter((type) => type === "pointerdown")).toHaveLength(1);
    expect(env.windowEvents.filter((type) => type === "keydown")).toHaveLength(1);
    expect(env.documentEvents).toEqual(["visibilitychange"]);

    // A successful gesture retries playback and unbinds both listeners.
    env.elements[0].playResolves = true;
    env.fireWindow("pointerdown");
    await flush();
    expect(env.windowRemovals).toEqual(["pointerdown", "keydown"]);
    expect(env.windowHandlerCount("pointerdown")).toBe(0);
    expect(env.windowHandlerCount("keydown")).toBe(0);

    // Further gestures find nothing left bound.
    env.fireWindow("pointerdown");
    expect(env.windowHandlerCount("pointerdown")).toBe(0);
  });

  it("pauses on tab hide and resumes only when it was playing", async () => {
    const env = stubPlayback(true);
    const mod = await freshAudio();
    mod.startMusic();
    await flush();
    const element = env.elements[0];
    const playsAfterStart = element.playCalls;
    expect(element.paused).toBe(false); // autoplay resolved: the track is "playing"

    env.setHidden(true);
    env.fireDocument("visibilitychange");
    expect(element.pauseCalls).toBe(1);
    expect(element.paused).toBe(true);

    env.setHidden(false);
    env.fireDocument("visibilitychange");
    expect(element.playCalls).toBe(playsAfterStart + 1);
    expect(element.pauseCalls).toBe(1);
  });
});
