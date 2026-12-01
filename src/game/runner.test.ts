// Phase 5.2 vitest port of the Phase 5.1 runner harness, using the amended
// tolerances recorded in docs/tests.md:
//   - ramp closed form within 1e-9 at t = 50 s,
//   - speed <= SPEED_MAX at every sampled step, with strict < checked only
//     at the representable 1000 s horizon (gap ~5.1e-10, above ulp(62)),
//   - frame-rate independence: runT and speed to 1e-9, distance to 0.15%
//     relative because distance accumulates as an O(dt) right-endpoint sum.
import { describe, it, expect } from "vitest";
import {
  RUNNER_TUNING,
  applyBoost,
  collectCoin,
  crash,
  createRunner,
  restart,
  stepRunner,
} from "./runner";
import type { Runner, SteerIntent } from "./types";

const T = RUNNER_TUNING;
const IDLE: SteerIntent = { dx: 0, dy: 0 };

function stepSeconds(r: Runner, dtS: number, seconds: number, intent: SteerIntent = IDLE): void {
  const ticks = Math.round(seconds / dtS);
  for (let i = 0; i < ticks; i++) {
    stepRunner(r, dtS, intent);
  }
}

/** Analytic ramp: SPEED_MAX - (SPEED_MAX - SPEED_START) * exp(-t / SPEED_TAU_S). */
function closedFormSpeed(t: number): number {
  return T.SPEED_MAX - (T.SPEED_MAX - T.SPEED_START) * Math.exp(-t / T.SPEED_TAU_S);
}

const RUN_FIELDS: (keyof Runner)[] = [
  "runT", "distance", "speed", "lateralX", "lateralY",
  "latVelX", "latVelY", "coins", "score", "boostRemainingS", "bank",
];

describe("runner auto-start", () => {
  it("first valid step moves ready to flying with distance > 0", () => {
    const r = createRunner();
    expect(r.state).toBe("ready");
    expect(r.distance).toBe(0);
    expect(r.speed).toBe(0);

    stepRunner(r, 0.05, IDLE);

    expect(r.state).toBe("flying");
    expect(r.distance).toBeGreaterThan(0);
    // One step integrates speed at the right endpoint of [0, 0.05].
    expect(r.speed).toBeCloseTo(closedFormSpeed(r.runT), 12);
    expect(r.distance).toBeCloseTo(r.speed * 0.05, 12);
    expect(r.distance).toBeGreaterThan(1.2);
  });
});

describe("runner speed ramp", () => {
  it("matches the closed form at t = 50 s within 1e-9 and never exceeds SPEED_MAX", () => {
    const r = createRunner();
    let maxSpeed = 0;
    let exceeded = 0;
    for (let i = 0; i < 5000; i++) {
      stepRunner(r, 0.01, IDLE);
      if (r.speed > maxSpeed) maxSpeed = r.speed;
      if (r.speed > T.SPEED_MAX) exceeded++;
    }
    expect(exceeded, "speed must never exceed SPEED_MAX at any sampled step").toBe(0);
    expect(maxSpeed).toBeLessThanOrEqual(T.SPEED_MAX);
    expect(Math.abs(r.runT - 50)).toBeLessThan(1e-9);
    expect(Math.abs(r.speed - closedFormSpeed(50))).toBeLessThan(1e-9);
  });

  it("stays strictly below SPEED_MAX at the representable 1000 s horizon", () => {
    const r = createRunner();
    let exceeded = 0;
    for (let i = 0; i < 10000; i++) {
      stepRunner(r, 0.1, IDLE);
      if (r.speed >= T.SPEED_MAX) exceeded++;
    }
    expect(exceeded).toBe(0);
    expect(Math.abs(r.runT - 1000)).toBeLessThan(1e-6);
    expect(r.speed).toBeLessThan(T.SPEED_MAX);
    const gap = T.SPEED_MAX - r.speed;
    // 37 * exp(-1000 / 40) = 5.14e-10, representable above ulp(62) ~ 7.1e-15.
    // Strict < is not asserted at horizons beyond ~1450 s: the gap then
    // rounds below the ulp of 62 and speed equals SPEED_MAX exactly.
    expect(gap).toBeGreaterThan(4e-10);
    expect(gap).toBeLessThan(1e-8);
  });
});

describe("runner frame-rate independence", () => {
  it("1000 x 0.01 s vs 100 x 0.1 s: runT and speed within 1e-9, distance within 0.15%", () => {
    const fine = createRunner();
    for (let i = 0; i < 1000; i++) stepRunner(fine, 0.01, IDLE);
    const coarse = createRunner();
    for (let i = 0; i < 100; i++) stepRunner(coarse, 0.1, IDLE);

    expect(Math.abs(fine.runT - coarse.runT)).toBeLessThan(1e-9);
    expect(Math.abs(fine.speed - coarse.speed)).toBeLessThan(1e-9);

    const rel = Math.abs(fine.distance - coarse.distance) / Math.max(fine.distance, coarse.distance);
    // Right-endpoint truncation is O(dt): the dt = 0.1 sum overshoots the
    // dt = 0.01 sum by about (0.1 - 0.01) / 2 * (f(10) - f(0)) = 0.368 units,
    // which is 0.1256% of 293 at the 10 s horizon.
    expect(rel).toBeLessThan(0.0015);
    expect(fine.distance).toBeGreaterThan(290);
    expect(coarse.distance).toBeGreaterThan(290);
  });
});

describe("runner corridor, steering and bank", () => {
  it("clamps lateralX exactly at +/-6 and lateralY exactly at +/-4", () => {
    const cases: { intent: SteerIntent; axis: "x" | "y"; bound: number }[] = [
      { intent: { dx: 1, dy: 0 }, axis: "x", bound: 6 },
      { intent: { dx: -1, dy: 0 }, axis: "x", bound: -6 },
      { intent: { dx: 0, dy: 1 }, axis: "y", bound: 4 },
      { intent: { dx: 0, dy: -1 }, axis: "y", bound: -4 },
    ];
    for (const c of cases) {
      const r = createRunner();
      let escaped = false;
      for (let i = 0; i < 1200; i++) {
        stepRunner(r, 0.05, c.intent);
        if (
          Math.abs(r.lateralX) > T.CORRIDOR_HALF_W ||
          Math.abs(r.lateralY) > T.CORRIDOR_HALF_H
        ) {
          escaped = true;
        }
      }
      expect(escaped, "corridor bounds must hold at every step").toBe(false);
      if (c.axis === "x") {
        expect(r.lateralX, "lateralX clamps exactly").toBe(c.bound);
        expect(Math.abs(r.lateralY)).toBeLessThanOrEqual(T.CORRIDOR_HALF_H);
      } else {
        expect(r.lateralY, "lateralY clamps exactly").toBe(c.bound);
        expect(Math.abs(r.lateralX)).toBeLessThanOrEqual(T.CORRIDOR_HALF_W);
      }
    }
  });

  it("steering reaches 95% of LAT_SPEED within 1 s", () => {
    const r = createRunner();
    stepSeconds(r, 0.05, 1, { dx: 1, dy: 0 });
    expect(r.latVelX).toBeGreaterThanOrEqual(0.95 * T.LAT_SPEED);
    expect(r.latVelX).toBeLessThanOrEqual(T.LAT_SPEED);
    expect(r.lateralX).toBeGreaterThan(0);
  });

  it("bank is positive for rightward input, negative for leftward, and returns to 0 at rest", () => {
    const right = createRunner();
    let minBank = Infinity;
    let maxBank = -Infinity;
    for (let i = 0; i < 120; i++) {
      stepRunner(right, 0.05, { dx: 1, dy: 0 });
      if (right.bank < minBank) minBank = right.bank;
      if (right.bank > maxBank) maxBank = right.bank;
    }
    expect(minBank, "rightward bank never dips negative").toBeGreaterThan(0);
    expect(maxBank).toBeGreaterThan(0.5);
    expect(maxBank).toBeLessThanOrEqual(T.BANK_MAX_RAD + 1e-12);

    const left = createRunner();
    let leftMax = -Infinity;
    for (let i = 0; i < 120; i++) {
      stepRunner(left, 0.05, { dx: -1, dy: 0 });
      if (left.bank > leftMax) leftMax = left.bank;
    }
    expect(leftMax, "leftward bank never goes positive").toBeLessThan(0);

    // At rest the bank decays back toward zero.
    for (let i = 0; i < 60; i++) stepRunner(right, 0.05, IDLE);
    expect(Math.abs(right.bank)).toBeLessThan(0.01);
    expect(Math.abs(right.latVelX)).toBeLessThan(1e-6);
  });
});

describe("runner boost, crash, restart and robustness", () => {
  it("boost multiplies forward distance by BOOST_FACTOR within 1e-6", () => {
    const boosted = createRunner();
    const plain = createRunner();
    applyBoost(boosted);
    expect(boosted.boostRemainingS).toBe(T.BOOST_DURATION_S);
    // Repeated application never stacks past a single duration.
    applyBoost(boosted);
    expect(boosted.boostRemainingS).toBe(T.BOOST_DURATION_S);

    const dt = 0.05;
    const windowTicks = Math.round(T.BOOST_DURATION_S / dt); // 80 steps = 4 s
    let sumBoosted = 0;
    let sumPlain = 0;
    let boostedSteps = 0;
    for (let i = 0; i < windowTicks; i++) {
      const b0 = boosted.distance;
      const p0 = plain.distance;
      stepRunner(boosted, dt, IDLE);
      stepRunner(plain, dt, IDLE);
      // The forward factor is decided by the post-decrement boost clock, so
      // only steps that still see a positive clock belong in the ratio.
      if (boosted.boostRemainingS > 0) {
        sumBoosted += boosted.distance - b0;
        sumPlain += plain.distance - p0;
        boostedSteps++;
      }
    }
    expect(boostedSteps).toBeGreaterThanOrEqual(windowTicks - 1);
    expect(Math.abs(sumBoosted / sumPlain - T.BOOST_FACTOR)).toBeLessThan(1e-6);
    // Over the full window the totals agree with BOOST_FACTOR as well.
    expect(Math.abs(boosted.distance / plain.distance - T.BOOST_FACTOR)).toBeLessThan(1e-6);

    // The clock hits exactly 0 one step past the window, and from then on
    // the boosted runner advances exactly like the unboosted one.
    stepRunner(boosted, dt, IDLE);
    stepRunner(plain, dt, IDLE);
    expect(boosted.boostRemainingS).toBe(0);
    const b1 = boosted.distance;
    const p1 = plain.distance;
    stepRunner(boosted, dt, IDLE);
    stepRunner(plain, dt, IDLE);
    expect(boosted.distance - b1).toBeCloseTo(plain.distance - p1, 9);
  });

  it("crash freezes every field and further crashes are no-ops", () => {
    const r = createRunner();
    stepSeconds(r, 0.05, 10, { dx: 1, dy: 0 });
    crash(r);
    expect(r.state).toBe("crashed");
    const frozen = JSON.stringify(r);
    for (let i = 0; i < 50; i++) stepRunner(r, 0.05, { dx: -1, dy: 1 });
    expect(JSON.stringify(r)).toBe(frozen);
    crash(r);
    expect(JSON.stringify(r)).toBe(frozen);
  });

  it("restart zeroes run fields and preserves bestScore", () => {
    const r = createRunner();
    r.bestScore = 4242;
    stepSeconds(r, 0.05, 5, { dx: 1, dy: -1 });
    applyBoost(r);
    r.coins = 7;
    expect(r.distance).toBeGreaterThan(0);
    expect(r.coins).toBe(7);

    restart(r);

    expect(r.state).toBe("ready");
    for (const f of RUN_FIELDS) {
      expect(r[f], `field ${f} must be zero after restart`).toBe(0);
    }
    expect(r.bestScore).toBe(4242);
  });

  it("invalid dt (NaN, Inf, -Inf, -1, 0) is a no-op", () => {
    const r = createRunner();
    stepSeconds(r, 0.05, 2);
    const before = JSON.stringify(r);
    for (const dt of [NaN, Infinity, -Infinity, -1, 0]) {
      stepRunner(r, dt, IDLE);
      expect(JSON.stringify(r), `dt ${dt} must not change state`).toBe(before);
    }
    expect(r.state).toBe("flying");
  });

  it("10,000 mixed-intent steps keep every field finite", () => {
    const r = createRunner();
    let seed = 123456789;
    for (let i = 0; i < 10000; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const dx = (((seed >>> 8) % 3) - 1) as -1 | 0 | 1;
      const dy = (((seed >>> 16) % 3) - 1) as -1 | 0 | 1;
      const dt = 0.01 + ((seed >>> 4) % 100) / 1000;
      if (i % 500 === 0) applyBoost(r);
      stepRunner(r, dt, { dx, dy });
    }
    expect(r.state).toBe("flying");
    for (const f of RUN_FIELDS) {
      expect(Number.isFinite(r[f]), `field ${f} = ${r[f]} must be finite`).toBe(true);
    }
    expect(r.distance).toBeGreaterThan(0);
    expect(r.speed).toBeLessThanOrEqual(T.SPEED_MAX);
    expect(r.boostRemainingS).toBeGreaterThanOrEqual(0);
    expect(Math.abs(r.lateralX)).toBeLessThanOrEqual(T.CORRIDOR_HALF_W);
    expect(Math.abs(r.lateralY)).toBeLessThanOrEqual(T.CORRIDOR_HALF_H);
  });

  it("a non-finite field is reset instead of propagated", () => {
    const r = createRunner();
    r.bestScore = 777;
    stepSeconds(r, 0.05, 2);
    r.distance = NaN;
    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("ready");
    expect(r.distance).toBe(0);
    expect(r.bestScore).toBe(777);
  });
});

describe("runner coin scoring", () => {
  it("collectCoin credits only while flying, applies floor(distance) + 10*coins, and the next step keeps it", () => {
    const r = createRunner();

    // ready: collectCoin is a no-op.
    collectCoin(r);
    expect(r.state).toBe("ready");
    expect(r.coins).toBe(0);
    expect(r.score).toBe(0);

    // First step auto-starts the run; now coins credit and score follows the
    // shared formula floor(distance) + 10 * coins.
    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("flying");
    const d1 = r.distance;
    collectCoin(r);
    expect(r.coins).toBe(1);
    expect(r.score).toBe(Math.floor(d1) + 10);
    collectCoin(r);
    expect(r.coins).toBe(2);
    expect(r.score).toBe(Math.floor(d1) + 20);

    // crashed: collectCoin is a no-op, nothing moves.
    crash(r);
    const frozenCoins = r.coins;
    const frozenScore = r.score;
    collectCoin(r);
    expect(r.state).toBe("crashed");
    expect(r.coins).toBe(frozenCoins);
    expect(r.score).toBe(frozenScore);

    // restart lands in ready with zeroed run fields; collectCoin stays a no-op.
    restart(r);
    collectCoin(r);
    expect(r.state).toBe("ready");
    expect(r.coins).toBe(0);
    expect(r.score).toBe(0);

    // Fly again, credit one coin, then take a normal step: the step
    // recomputes score from distance and coins, so the coin increment must
    // survive (no overwrite back to plain floor(distance)).
    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("flying");
    collectCoin(r);
    expect(r.coins).toBe(1);
    const scoreAfterCollect = r.score;
    expect(scoreAfterCollect).toBe(Math.floor(r.distance) + 10);

    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("flying");
    expect(r.coins).toBe(1);
    expect(r.score).toBe(Math.floor(r.distance) + r.coins * 10);
    expect(r.score - Math.floor(r.distance), "coin credit must survive the step").toBe(10);
    expect(r.score).toBeGreaterThanOrEqual(scoreAfterCollect);
    expect(r.score).toBeGreaterThan(Math.floor(r.distance));
  });
});
