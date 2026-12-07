import { describe, expect, it, beforeEach } from "vitest";
import {
  consumeHitstop,
  cursorModeSnapshot,
  feedbackSnapshot,
  resetFeedback,
  setCursorMode,
  subscribeCursorMode,
  subscribeFeedback,
  triggerImpact,
} from "./feedback";

describe("feedback store", () => {
  beforeEach(() => {
    resetFeedback();
    setCursorMode("default");
  });

  it("sets 60ms hitstop for shield, hull, and crash impacts", () => {
    for (const kind of ["shield", "hull", "crash"] as const) {
      resetFeedback();
      triggerImpact(kind);
      expect(feedbackSnapshot().impactKind).toBe(kind);
      expect(feedbackSnapshot().hitstopRemainingS).toBeCloseTo(0.06, 5);
    }
  });

  it("sets 0ms hitstop for warp and nearmiss while pulsing glitchPulseId", () => {
    const startId = feedbackSnapshot().glitchPulseId;
    triggerImpact("warp");
    expect(feedbackSnapshot().hitstopRemainingS).toBe(0);
    expect(feedbackSnapshot().glitchPulseId).toBe(startId + 1);
    expect(feedbackSnapshot().glitchIntensity).toBeCloseTo(0.45, 5);

    triggerImpact("nearmiss");
    expect(feedbackSnapshot().hitstopRemainingS).toBe(0);
    expect(feedbackSnapshot().glitchPulseId).toBe(startId + 2);
    expect(feedbackSnapshot().glitchIntensity).toBeCloseTo(0.25, 5);
  });

  it("consumeHitstop freezes sim dt until 60ms elapses and returns remainder", () => {
    triggerImpact("hull");
    expect(consumeHitstop(0.02)).toBe(0);
    expect(consumeHitstop(0.03)).toBe(0);
    const remainder = consumeHitstop(0.025);
    expect(remainder).toBeCloseTo(0.015, 5);
    expect(consumeHitstop(0.016)).toBeCloseTo(0.016, 5);
  });

  it("consumeHitstop guards non-finite and non-positive dt", () => {
    triggerImpact("crash");
    expect(consumeHitstop(0)).toBe(0);
    expect(consumeHitstop(-0.05)).toBe(0);
    expect(consumeHitstop(Number.NaN)).toBe(0);
    expect(consumeHitstop(Number.POSITIVE_INFINITY)).toBe(0);
    expect(feedbackSnapshot().hitstopRemainingS).toBeCloseTo(0.06, 5);
  });

  it("resetFeedback clears active hitstop and notifies subscribers", () => {
    let calls = 0;
    const unsub = subscribeFeedback(() => {
      calls += 1;
    });
    triggerImpact("hull");
    resetFeedback();
    unsub();

    expect(calls).toBe(2);
    expect(feedbackSnapshot().hitstopRemainingS).toBe(0);
    expect(feedbackSnapshot().impactKind).toBe("none");
  });

  it("notifies cursor mode subscribers only on mode changes", () => {
    let calls = 0;
    const unsub = subscribeCursorMode(() => {
      calls += 1;
    });
    setCursorMode("interactive");
    setCursorMode("interactive");
    setCursorMode("orbit");
    unsub();

    expect(calls).toBe(2);
    expect(cursorModeSnapshot()).toBe("orbit");
  });
});
