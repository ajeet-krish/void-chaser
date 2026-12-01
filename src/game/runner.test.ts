// Phase 5.2 vitest port of the Phase 5.1 runner harness, using the amended
// tolerances recorded in docs/tests.md:
//   - ramp closed form within 1e-9 at t = 50 s,
//   - speed <= SPEED_MAX at every sampled step, with strict < checked only
//     at the representable 1000 s horizon (gap ~5.1e-10, above ulp(62)),
//   - frame-rate independence: runT and speed to 1e-9, distance to 0.25%
//     relative because distance accumulates as an O(dt) right-endpoint sum
//     (measured 0.1894% at t = 10 s with SPEED_START 18), plus both sums
//     tracked against the analytic distance closed form.
import { describe, it, expect } from "vitest";
import {
  RUNNER_TUNING,
  absorbHit,
  applyBoost,
  collectCoin,
  collectShield,
  crash,
  createRunner,
  restart,
  snapshotOf,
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

/** Analytic distance: integral of the ramp,
 *  SPEED_MAX*t - (SPEED_MAX - SPEED_START)*SPEED_TAU_S*(1 - exp(-t/SPEED_TAU_S)). */
function closedFormDistance(t: number): number {
  return T.SPEED_MAX * t
    - (T.SPEED_MAX - T.SPEED_START) * T.SPEED_TAU_S * (1 - Math.exp(-t / T.SPEED_TAU_S));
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
    // Playtest round 2 floor: the ramp now starts at SPEED_START (18), so the
    // first right endpoint yields distance > SPEED_START * dt, not > 1.2.
    expect(r.distance).toBeGreaterThan(T.SPEED_START * 0.05);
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
    // (SPEED_MAX - SPEED_START) * exp(-1000 / SPEED_TAU_S) = 44 * e^-25
    // = 6.11e-10, representable above ulp(62) ~ 7.1e-15.
    // Strict < is not asserted at horizons beyond ~1450 s: the gap then
    // rounds below the ulp of 62 and speed equals SPEED_MAX exactly.
    expect(gap).toBeGreaterThan(4e-10);
    expect(gap).toBeLessThan(1e-8);
  });
});

describe("runner frame-rate independence", () => {
  it("1000 x 0.01 s vs 100 x 0.1 s: runT and speed within 1e-9, distance within 0.25%", () => {
    const fine = createRunner();
    for (let i = 0; i < 1000; i++) stepRunner(fine, 0.01, IDLE);
    const coarse = createRunner();
    for (let i = 0; i < 100; i++) stepRunner(coarse, 0.1, IDLE);

    expect(Math.abs(fine.runT - coarse.runT)).toBeLessThan(1e-9);
    expect(Math.abs(fine.speed - coarse.speed)).toBeLessThan(1e-9);

    // Both integrators track the analytic distance integral to their own
    // right-endpoint truncation term: dt = 0.01 sums within 0.1 of the
    // closed form (measured 0.049), dt = 0.1 sums within 1 (measured 0.486).
    const d10 = closedFormDistance(10);
    expect(Math.abs(fine.distance - d10), "fine sum vs closed form").toBeLessThan(0.1);
    expect(Math.abs(coarse.distance - d10), "coarse sum vs closed form").toBeLessThan(1);

    const rel = Math.abs(fine.distance - coarse.distance) / Math.max(fine.distance, coarse.distance);
    // Right-endpoint truncation is O(dt): the dt = 0.1 sum overshoots the
    // dt = 0.01 sum by about (0.1 - 0.01) / 2 * (v(10) - v(0)) units, where
    // v(10) - v(0) = 27.73 - SPEED_START(18) = 9.73, i.e. 0.438 units.
    // With SPEED_START 25 that term was 0.368 of 293 (0.1256%); the slower
    // start shrinks the distance integral more than the term, so the
    // measured 10 s relative gap is now 0.1894% of 230.7 (tolerance 0.25%).
    expect(rel).toBeLessThan(0.0025);
    // Speed never drops below the ramp start, so both sums beat v0 * 10.
    expect(fine.distance).toBeGreaterThan(T.SPEED_START * 10);
    expect(coarse.distance).toBeGreaterThan(T.SPEED_START * 10);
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
    // Spend the starting shield charge so restart has something to restore.
    expect(absorbHit(r), "held charge absorbs the first hit").toBe(true);
    expect(r.shield).toBe(false);

    restart(r);

    expect(r.state).toBe("ready");
    for (const f of RUN_FIELDS) {
      expect(r[f], `field ${f} must be zero after restart`).toBe(0);
    }
    expect(r.bestScore).toBe(4242);
    expect(r.shield, "restart restores the spent shield charge").toBe(true);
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

// Playtest round 2: shield lifecycle. The runner now carries a boolean shield
// charge: true at creation, true after restart, spendable by absorbHit and
// rechargable by collectShield (flying only). The snapshot exposes it to the
// HUD, so every transition is asserted through both the live field and
// snapshotOf.
describe("runner shield lifecycle", () => {
  it("createRunner starts shield held, absorbHit consumes it once, snapshotOf mirrors both", () => {
    const r = createRunner();
    expect(r.shield, "every run starts with one charge").toBe(true);
    expect(snapshotOf(r).shield).toBe(true);

    expect(absorbHit(r), "first hit is absorbed").toBe(true);
    expect(r.shield).toBe(false);
    expect(snapshotOf(r).shield, "snapshot mirrors the spent charge").toBe(false);

    expect(absorbHit(r), "second hit finds no charge").toBe(false);
    expect(r.shield, "a spent charge never flips back on its own").toBe(false);
    expect(snapshotOf(r).shield).toBe(false);
  });

  it("collectShield no-ops outside flying and recharges for exactly one more absorb", () => {
    const r = createRunner();

    // ready: forced-spent charge must stay spent (no auto collect).
    r.shield = false;
    collectShield(r);
    expect(r.shield, "ready state must not collect a shield").toBe(false);

    // flying: collects, and the recharge is single-use.
    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("flying");
    collectShield(r);
    expect(r.shield, "flying collects a shield").toBe(true);
    expect(absorbHit(r)).toBe(true);
    expect(r.shield).toBe(false);
    expect(absorbHit(r), "recharged shield is consumed exactly once").toBe(false);

    // crashed: forced-spent charge must stay spent.
    crash(r);
    r.shield = false;
    collectShield(r);
    expect(r.shield, "crashed state must not collect a shield").toBe(false);

    // restart restores the charge; collectShield stays gated while ready.
    restart(r);
    expect(r.shield, "restart restores the charge").toBe(true);
    r.shield = false;
    collectShield(r);
    expect(r.shield, "ready after restart must not collect a shield").toBe(false);
  });

  it("SPEED_START is 18 after playtest round 2; SPEED_MAX and TAU are unchanged", () => {
    expect(T.SPEED_START).toBe(18);
    expect(T.SPEED_MAX).toBe(62);
    expect(T.SPEED_TAU_S).toBe(40);
    expect(T.SPEED_START).toBeGreaterThan(0);
    expect(T.SPEED_START).toBeLessThan(T.SPEED_MAX);

    // The ramp closed form still matches the simulation with the new start
    // value: one step lands on SPEED_MAX - (SPEED_MAX - SPEED_START) * e^(-dt/TAU).
    const r = createRunner();
    stepRunner(r, 0.1, IDLE);
    expect(r.speed).toBeCloseTo(closedFormSpeed(r.runT), 12);
    expect(r.speed).toBeCloseTo(
      T.SPEED_MAX - (T.SPEED_MAX - T.SPEED_START) * Math.exp(-0.1 / T.SPEED_TAU_S),
      12,
    );
  });
});
