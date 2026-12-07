// Lightweight game-feel feedback and cursor mode store.
// Pure TS with zero per-frame allocation; safe in Node tests and SSR.

export type ImpactKind = "none" | "shield" | "hull" | "crash" | "warp" | "nearmiss";
export type CursorMode = "default" | "interactive" | "orbit" | "orbit-drag" | "flight-hidden";

export interface FeedbackSnapshot {
  hitstopRemainingS: number;
  impactKind: ImpactKind;
  glitchPulseId: number;
  glitchIntensity: number;
}

const HITSTOP_DURATION_S = 0.06;

let hitstopRemainingS = 0;
let impactKind: ImpactKind = "none";
let glitchPulseId = 0;
let glitchIntensity = 0;

let cachedFeedbackSnap: FeedbackSnapshot = {
  hitstopRemainingS,
  impactKind,
  glitchPulseId,
  glitchIntensity,
};

let cursorMode: CursorMode = "default";

const feedbackListeners = new Set<() => void>();
const cursorListeners = new Set<() => void>();

function refreshFeedbackSnapshot(): void {
  cachedFeedbackSnap = {
    hitstopRemainingS,
    impactKind,
    glitchPulseId,
    glitchIntensity,
  };
  for (const listener of feedbackListeners) {
    listener();
  }
}

/** Triggers hitstop (60ms for obstacle hits) and an Astrodither glitch/impact pulse. */
export function triggerImpact(kind: Exclude<ImpactKind, "none">): void {
  impactKind = kind;
  glitchPulseId += 1;

  if (kind === "shield") {
    hitstopRemainingS = HITSTOP_DURATION_S;
    glitchIntensity = 0.65;
  } else if (kind === "hull") {
    hitstopRemainingS = HITSTOP_DURATION_S;
    glitchIntensity = 0.9;
  } else if (kind === "crash") {
    hitstopRemainingS = HITSTOP_DURATION_S;
    glitchIntensity = 1.0;
  } else if (kind === "warp") {
    glitchIntensity = 0.45;
  } else {
    glitchIntensity = 0.25;
  }

  refreshFeedbackSnapshot();
}

/** Consumes hitstop time and returns the remaining simulation delta for this frame. */
export function consumeHitstop(dtS: number): number {
  if (!Number.isFinite(dtS) || dtS <= 0) {
    return 0;
  }
  if (hitstopRemainingS <= 0) {
    return dtS;
  }
  if (dtS <= hitstopRemainingS) {
    hitstopRemainingS -= dtS;
    return 0;
  }
  const remainder = dtS - hitstopRemainingS;
  hitstopRemainingS = 0;
  return remainder;
}

/** Clears active hitstop and resets impact state (used on run restart and tests). */
export function resetFeedback(): void {
  hitstopRemainingS = 0;
  impactKind = "none";
  glitchIntensity = 0;
  refreshFeedbackSnapshot();
}

export function feedbackSnapshot(): FeedbackSnapshot {
  return cachedFeedbackSnap;
}

export function subscribeFeedback(listener: () => void): () => void {
  feedbackListeners.add(listener);
  return () => {
    feedbackListeners.delete(listener);
  };
}

export function setCursorMode(mode: CursorMode): void {
  if (cursorMode === mode) {
    return;
  }
  cursorMode = mode;
  for (const listener of cursorListeners) {
    listener();
  }
}

export function cursorModeSnapshot(): CursorMode {
  return cursorMode;
}

export function subscribeCursorMode(listener: () => void): () => void {
  cursorListeners.add(listener);
  return () => {
    cursorListeners.delete(listener);
  };
}
