// Permanent looping soundtrack: one shared audio element with persisted volume and mute, autoplay-gated start with gesture retry, and tab-visibility pause/resume. State only; the quickbar controls and the rig consume it through the subscribe/snapshot pair.

const MUSIC_SRC = "/audio/monume-cyberpunk-603951.mp3";
const MUSIC_STORAGE_KEY = "voidchaser:music";
const DEFAULT_VOLUME = 0.55;

export interface MusicState {
  /** Linear gain 0..1 used while unmuted. */
  readonly volume: number;
  /** When true the gain is forced to 0; playback itself keeps running. */
  readonly muted: boolean;
}

let snapshot: MusicState = { volume: DEFAULT_VOLUME, muted: false };
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let hydrated = false;
let gestureBound = false;
let visibleBound = false;
let wasPlayingBeforeHide = false;

function emit(): void {
  listeners.forEach((listener) => listener());
}

/**
 * Reads the persisted volume and mute once per browser session. On the server
 * or when storage is unavailable the store stays unloaded, so a later
 * browser-side call can still hydrate. Storage failures, corrupt JSON and
 * payloads that fail validation keep the defaults. Never throws.
 */
function hydrate(): void {
  if (hydrated) {
    return;
  }
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  hydrated = true;
  try {
    const raw = localStorage.getItem(MUSIC_STORAGE_KEY);
    if (raw === null) {
      return;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return;
    }
    const stored = parsed as { volume?: unknown; muted?: unknown };
    if (typeof stored.volume !== "number" || !Number.isFinite(stored.volume)) {
      return;
    }
    if (typeof stored.muted !== "boolean") {
      return;
    }
    const volume = Math.min(1, Math.max(0, stored.volume));
    if (volume !== snapshot.volume || stored.muted !== snapshot.muted) {
      snapshot = { volume, muted: stored.muted };
    }
  } catch {
    // Unreadable storage keeps the defaults.
  }
}

/**
 * Writes the current snapshot under the music key. A blocked storage session
 * keeps the state in memory.
 */
function persist(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(MUSIC_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage blocked; the session keeps the state.
  }
}

/** Mirrors the snapshot onto the element: mute is gain 0, never a pause. */
function applyVolume(): void {
  if (audio === null) {
    return;
  }
  audio.volume = snapshot.muted ? 0 : snapshot.volume;
}

/**
 * Lazily creates the singleton element on first client access, with looping
 * enabled and the current snapshot applied. Never constructs one during SSR
 * and returns null there; callers are client-side.
 */
function getAudio(): HTMLAudioElement | null {
  hydrate();
  if (typeof window === "undefined") {
    return null;
  }
  if (audio === null) {
    audio = new Audio(MUSIC_SRC);
    audio.loop = true;
    applyVolume();
  }
  return audio;
}

/** Stops the track when the tab hides and resumes only when it was playing. */
function handleVisibilityChange(): void {
  if (audio === null) {
    return;
  }
  if (document.hidden) {
    wasPlayingBeforeHide = !audio.paused;
    audio.pause();
  } else if (wasPlayingBeforeHide) {
    wasPlayingBeforeHide = false;
    audio.play().catch(() => {});
  }
}

/**
 * Binds at most one pointerdown and keydown pair on window; each retry plays
 * the track and unbinds both listeners on success.
 */
function bindGestureRetry(): void {
  if (gestureBound) {
    return;
  }
  gestureBound = true;
  const retry = (): void => {
    const element = getAudio();
    if (element === null) {
      return;
    }
    element
      .play()
      .then(() => {
        window.removeEventListener("pointerdown", retry);
        window.removeEventListener("keydown", retry);
        gestureBound = false;
      })
      .catch(() => {
        // Autoplay still blocked; the pair stays bound for the next gesture.
      });
  };
  window.addEventListener("pointerdown", retry);
  window.addEventListener("keydown", retry);
}

/**
 * getSnapshot for useSyncExternalStore: hydrates on first client access and
 * returns the same object until a value changes, so reference equality holds
 * across calls.
 */
export function musicSnapshot(): MusicState {
  hydrate();
  return snapshot;
}

/** Registers a change listener and returns the matching unsubscribe function. */
export function subscribeMusic(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Sets the volume: input is clamped to 0..1, non-finite input is ignored, and
 * the change is persisted, applied and emitted only when it differs.
 */
export function setMusicVolume(volume: number): void {
  if (!Number.isFinite(volume)) {
    return;
  }
  const next = Math.min(1, Math.max(0, volume));
  hydrate();
  if (next === snapshot.volume) {
    return;
  }
  snapshot = { volume: next, muted: snapshot.muted };
  persist();
  applyVolume();
  emit();
}

/**
 * Flips mute, then persists, applies and emits. Muting only zeroes the gain,
 * so the track keeps playing and the soundtrack stays permanent.
 */
export function toggleMusicMute(): void {
  hydrate();
  snapshot = { volume: snapshot.volume, muted: !snapshot.muted };
  persist();
  applyVolume();
  emit();
}

/**
 * Idempotent entry point for a client effect: starts the looping track,
 * retries from the first user gesture when autoplay is blocked, and pauses or
 * resumes with tab visibility. Repeated calls never bind listeners twice.
 */
export function startMusic(): void {
  if (typeof window === "undefined") {
    return;
  }
  const element = getAudio();
  if (element === null) {
    return;
  }
  if (!visibleBound) {
    visibleBound = true;
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
  element.play().catch(() => {
    bindGestureRetry();
  });
}
