// Phase 5.2 vitest port of the Phase 5.1 runner harness, using the amended
// tolerances recorded in docs/tests.md:
//   - ramp closed form within 1e-9 at t = 50 s,
//   - speed <= SPEED_MAX at every sampled step, with strict < checked only
//     at the representable 1000 s horizon (gap ~5.1e-10, above ulp(62)),
//   - frame-rate independence: runT and speed to 1e-9, distance to 0.25%
//     relative because distance accumulates as an O(dt) right-endpoint sum
//     (measured 0.1894% at t = 10 s with SPEED_START 18), plus both sums
//     tracked against the analytic distance closed form.
//
// Playtest round 3 replaces the round-1/2 boost suite with slow motion and
// adds the hull suites: RUNNER_TUNING now carries HP_MAX 3, IFRAMES_S 1.2,
// SLOWMO_FACTOR 0.45 and SLOWMO_DURATION_S 3.5 (BOOST_FACTOR and
// BOOST_DURATION_S are gone), the Runner carries hp / iFramesS /
// slowmoRemainingS (boostRemainingS is gone), and the new exports applySlowmo,
// collectRepair and applyHit drive the hull gameplay.
import { describe, it, expect } from "vitest";
import {
  RUNNER_TUNING,
  absorbHit,
  applyHit,
  applySlowmo,
  collectCoin,
  collectRepair,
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

// Fields restart must zero. hp is deliberately absent: restart restores it to
// HP_MAX, not 0 (asserted separately below), and bestScore is preserved.
const RUN_FIELDS: (keyof Runner)[] = [
  "runT", "distance", "speed", "lateralX", "lateralY",
  "latVelX", "latVelY", "coins", "score", "iFramesS", "slowmoRemainingS", "bank",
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

describe("runner slow motion, crash, restart and robustness", () => {
  it("slow motion multiplies forward distance by SLOWMO_FACTOR within 1e-6", () => {
    const slowed = createRunner();
    const plain = createRunner();
    // applySlowmo only fires while flying, so both runners take one step
    // first (auto-start), then the slow one refills its clock.
    stepRunner(slowed, 0.05, IDLE);
    stepRunner(plain, 0.05, IDLE);
    expect(slowed.state).toBe("flying");
    applySlowmo(slowed);
    expect(slowed.slowmoRemainingS).toBe(T.SLOWMO_DURATION_S);
    // Repeated application refills to the same single duration, never stacks.
    applySlowmo(slowed);
    expect(slowed.slowmoRemainingS).toBe(T.SLOWMO_DURATION_S);

    const dt = 0.05;
    const windowTicks = Math.round(T.SLOWMO_DURATION_S / dt); // 70 steps = 3.5 s
    let sumSlowed = 0;
    let sumPlain = 0;
    let slowedSteps = 0;
    for (let i = 0; i < windowTicks; i++) {
      const s0 = slowed.distance;
      const p0 = plain.distance;
      stepRunner(slowed, dt, IDLE);
      stepRunner(plain, dt, IDLE);
      // The forward factor is decided by the post-decrement slow-mo clock, so
      // only steps that still see a positive clock belong in the ratio.
      expect(slowed.slowmoRemainingS).toBeGreaterThanOrEqual(0);
      if (slowed.slowmoRemainingS > 0) {
        sumSlowed += slowed.distance - s0;
        sumPlain += plain.distance - p0;
        slowedSteps++;
      }
    }
    expect(slowedSteps).toBeGreaterThanOrEqual(windowTicks - 1);
    expect(Math.abs(sumSlowed / sumPlain - T.SLOWMO_FACTOR)).toBeLessThan(1e-6);
    // The slowed runner trails the plain one: a 0.45x factor is a slowdown,
    // not a speedup (the removed boost had factor > 1).
    expect(slowed.distance).toBeLessThan(plain.distance);
    expect(slowed.slowmoRemainingS).toBeLessThan(1e-9);

    // The clock hits exactly 0 one step past the window, and from then on
    // the slowed runner advances exactly like the plain one.
    stepRunner(slowed, dt, IDLE);
    stepRunner(plain, dt, IDLE);
    expect(slowed.slowmoRemainingS).toBe(0);
    const s1 = slowed.distance;
    const p1 = plain.distance;
    stepRunner(slowed, dt, IDLE);
    stepRunner(plain, dt, IDLE);
    expect(slowed.distance - s1).toBeCloseTo(plain.distance - p1, 9);
  });

  it("applySlowmo refills to SLOWMO_DURATION_S, counts down in stepRunner, and no-ops outside flying", () => {
    const r = createRunner();
    // ready: the refill is gated to live runs.
    applySlowmo(r);
    expect(r.slowmoRemainingS, "ready must not collect slow motion").toBe(0);

    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("flying");
    applySlowmo(r);
    expect(r.slowmoRemainingS).toBe(T.SLOWMO_DURATION_S);
    expect(snapshotOf(r).slowmoRemainingS, "snapshot mirrors the clock").toBe(
      T.SLOWMO_DURATION_S,
    );

    // Each step ticks the clock down by dt (post-decrement arithmetic)...
    stepRunner(r, 0.05, IDLE);
    expect(r.slowmoRemainingS).toBeCloseTo(T.SLOWMO_DURATION_S - 0.05, 12);

    // ...a refill while active resets to the full duration (documented
    // "refills slow motion" semantics, never additive)...
    applySlowmo(r);
    expect(r.slowmoRemainingS).toBe(T.SLOWMO_DURATION_S);

    // ...and the clock clamps at exactly 0 after the duration expires.
    stepSeconds(r, 0.05, 100);
    expect(r.slowmoRemainingS).toBe(0);

    // crashed: refill is gated off.
    crash(r);
    applySlowmo(r);
    expect(r.slowmoRemainingS, "crashed must not collect slow motion").toBe(0);

    // restart clears any active clock.
    restart(r);
    expect(r.slowmoRemainingS).toBe(0);
    expect(r.state).toBe("ready");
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

  it("restart zeroes run fields, restores HP_MAX, and preserves bestScore", () => {
    const r = createRunner();
    r.bestScore = 4242;
    stepSeconds(r, 0.05, 5, { dx: 1, dy: -1 });
    applySlowmo(r);
    r.coins = 7;
    expect(r.distance).toBeGreaterThan(0);
    expect(r.coins).toBe(7);
    // Spend the starting shield charge and drain two hull points so restart
    // has both to restore.
    expect(absorbHit(r), "held charge absorbs the first hit").toBe(true);
    expect(r.shield).toBe(false);
    expect(applyHit(r), "first unshielded hit damages").toBe("damaged");
    expect(applyHit(r), "second hit during i-frames is absorbed").toBe("iframe");
    r.hp = 1;
    expect(r.slowmoRemainingS).toBe(T.SLOWMO_DURATION_S);

    restart(r);

    expect(r.state).toBe("ready");
    for (const f of RUN_FIELDS) {
      expect(r[f], `field ${f} must be zero after restart`).toBe(0);
    }
    expect(r.bestScore).toBe(4242);
    expect(r.shield, "restart restores the spent shield charge").toBe(true);
    expect(r.hp, "restart restores the full hull").toBe(T.HP_MAX);
    expect(r.iFramesS, "restart clears the i-frame clock").toBe(0);
    expect(r.slowmoRemainingS, "restart clears the slow-mo clock").toBe(0);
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
      if (i % 500 === 0) applySlowmo(r);
      stepRunner(r, dt, { dx, dy });
    }
    expect(r.state).toBe("flying");
    for (const f of RUN_FIELDS) {
      expect(Number.isFinite(r[f]), `field ${f} = ${r[f]} must be finite`).toBe(true);
    }
    expect(r.distance).toBeGreaterThan(0);
    expect(r.speed).toBeLessThanOrEqual(T.SPEED_MAX);
    expect(r.slowmoRemainingS).toBeGreaterThanOrEqual(0);
    expect(r.slowmoRemainingS).toBeLessThanOrEqual(T.SLOWMO_DURATION_S);
    expect(r.iFramesS).toBeGreaterThanOrEqual(0);
    expect(r.hp).toBe(T.HP_MAX);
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

// Playtest round 3: hull points and i-frames. applyHit resolves a hostile
// contact without the shield layer (EndlessRig checks i-frames and absorbHit
// first, then calls applyHit): i-frames absorb the hit for free, otherwise one
// hull point drops and fresh i-frames start, and the third unshielded hit of
// the run returns "dead". create/restart restore HP_MAX.
describe("runner hull and i-frames", () => {
  it("createRunner starts at HP_MAX with no i-frames; snapshotOf mirrors hp and the clocks", () => {
    const r = createRunner();
    expect(r.hp).toBe(T.HP_MAX);
    expect(r.iFramesS).toBe(0);
    expect(r.slowmoRemainingS).toBe(0);
    const snap = snapshotOf(r);
    expect(snap.hp).toBe(T.HP_MAX);
    expect(snap.iFramesS).toBe(0);
    expect(snap.slowmoRemainingS).toBe(0);
  });

  it("applyHit drains 3 -> 2 -> 1 -> dead, absorbs repeats while i-frames hold, and grants fresh 1.2 s each hit", () => {
    const r = createRunner();
    stepRunner(r, 0.05, IDLE); // start the run: production only hits while flying
    expect(r.hp).toBe(3);

    // Hit 1: damaged with a fresh i-frame clock.
    expect(applyHit(r)).toBe("damaged");
    expect(r.hp).toBe(2);
    expect(r.iFramesS).toBe(T.IFRAMES_S);

    // A repeat hit inside the i-frame window costs nothing and leaves the
    // clock exactly where it was (i-frames are not extended by missed hits).
    expect(applyHit(r)).toBe("iframe");
    expect(r.hp).toBe(2);
    expect(r.iFramesS).toBe(T.IFRAMES_S);

    // The clock ticks down inside stepRunner and clamps at exactly 0.
    stepRunner(r, 0.05, IDLE);
    expect(r.iFramesS).toBeCloseTo(T.IFRAMES_S - 0.05, 12);
    stepSeconds(r, 0.05, 1.3); // 0.05 + 1.30 > 1.2 s total
    expect(r.iFramesS).toBe(0);

    // Hit 2 after expiry: damaged again with brand-new i-frames.
    expect(applyHit(r)).toBe("damaged");
    expect(r.hp).toBe(1);
    expect(r.iFramesS).toBe(T.IFRAMES_S);

    // Hit 3 after another expiry window ends the run.
    stepSeconds(r, 0.05, 1.3);
    expect(r.iFramesS).toBe(0);
    expect(applyHit(r)).toBe("dead");
    expect(r.hp).toBe(0);

    // restart restores the full hull and clears both clocks.
    restart(r);
    expect(r.hp).toBe(T.HP_MAX);
    expect(r.iFramesS).toBe(0);
    expect(r.slowmoRemainingS).toBe(0);
    expect(r.state).toBe("ready");
  });

  it("lethal hit grants i-frames that freeze while crashed", () => {
    const r = createRunner();
    stepRunner(r, 0.05, IDLE); // start the run: production only hits while flying
    expect(r.hp).toBe(3);

    // Chain 3 -> 2 -> 1 -> dead, expiring the i-frame window between hits.
    expect(applyHit(r)).toBe("damaged");
    expect(r.hp).toBe(2);
    stepSeconds(r, 0.05, 1.3); // drains the fresh 1.2 s window to exactly 0
    expect(r.iFramesS).toBe(0);
    expect(applyHit(r)).toBe("damaged");
    expect(r.hp).toBe(1);
    stepSeconds(r, 0.05, 1.3);
    expect(r.iFramesS).toBe(0);

    // Killing blow: applyHit grants fresh i-frames BEFORE returning "dead".
    // Review accepted this (the rig gates the blink on state), so it is
    // pinned here as accepted behavior, not a bug.
    expect(applyHit(r)).toBe("dead");
    expect(r.hp).toBe(0);
    expect(r.iFramesS, "fresh grant on the killing blow").toBe(
      RUNNER_TUNING.IFRAMES_S,
    );

    // EndlessRig calls crash(runner) when the outcome is "dead".
    crash(r);
    expect(r.state).toBe("crashed");

    // stepRunner early-returns while crashed, so the clock is frozen: 50
    // frames x 0.05 s = 2.5 s would otherwise drain the 1.2 s window to 0.
    for (let i = 0; i < 50; i++) stepRunner(r, 0.05, IDLE);
    expect(r.iFramesS, "crashed clock is frozen").toBe(RUNNER_TUNING.IFRAMES_S);
    expect(r.hp).toBe(0);
    expect(r.state).toBe("crashed");

    // restart zeroes the frozen grant along with the rest of the run.
    restart(r);
    expect(r.iFramesS, "restart clears the frozen grant").toBe(0);
    expect(r.hp).toBe(T.HP_MAX);
    expect(r.state).toBe("ready");
  });

  it("collectRepair restores one hull point only while flying and damaged", () => {
    const r = createRunner();

    // ready: not flying, no collect.
    expect(collectRepair(r), "ready must not collect").toBe(false);
    expect(r.hp).toBe(T.HP_MAX);

    stepRunner(r, 0.05, IDLE);
    expect(r.state).toBe("flying");

    // full hull: false with no change, so the caller can leave the pickup.
    expect(collectRepair(r), "full hull refuses a repair").toBe(false);
    expect(r.hp).toBe(T.HP_MAX);

    // damaged: +1 per collect, capped at HP_MAX.
    r.hp = 1;
    expect(collectRepair(r)).toBe(true);
    expect(r.hp).toBe(2);
    expect(collectRepair(r)).toBe(true);
    expect(r.hp).toBe(T.HP_MAX);
    expect(collectRepair(r), "the fill above landed at HP_MAX").toBe(false);
    expect(r.hp).toBe(T.HP_MAX);

    // crashed: no collect even when damaged.
    crash(r);
    r.hp = 2;
    expect(collectRepair(r), "crashed must not collect").toBe(false);
    expect(r.hp).toBe(2);

    // restart: ready at full hull, collect still refused.
    restart(r);
    expect(r.hp).toBe(T.HP_MAX);
    expect(collectRepair(r)).toBe(false);
    expect(r.hp).toBe(T.HP_MAX);
  });
});

// Playtest round 3 tuning pins. Field names are part of the public contract
// (the honesty panel and tests cite them), so both the new values and the
// absence of the removed boost constants are asserted here.
describe("runner playtest round 3 tuning", () => {
  it("pins HP_MAX 3, IFRAMES_S 1.2, SLOWMO_FACTOR 0.45, SLOWMO_DURATION_S 3.5 and proves the boost constants are gone", () => {
    expect(T.HP_MAX).toBe(3);
    expect(T.IFRAMES_S).toBe(1.2);
    expect(T.SLOWMO_FACTOR).toBe(0.45);
    expect(T.SLOWMO_DURATION_S).toBe(3.5);
    expect(T.SLOWMO_FACTOR).toBeGreaterThan(0);
    expect(T.SLOWMO_FACTOR).toBeLessThan(1);
    expect(T.IFRAMES_S).toBeGreaterThan(0);
    expect(T.IFRAMES_S).toBeLessThanOrEqual(T.SLOWMO_DURATION_S);

    // Removed boost contract: neither tuning nor the runner carries it.
    const tuningKeys = Object.keys(T);
    expect(tuningKeys).not.toContain("BOOST_FACTOR");
    expect(tuningKeys).not.toContain("BOOST_DURATION_S");
    const runnerKeys = Object.keys(createRunner());
    expect(runnerKeys).not.toContain("boostRemainingS");
    expect(runnerKeys).toContain("hp");
    expect(runnerKeys).toContain("iFramesS");
    expect(runnerKeys).toContain("slowmoRemainingS");
    const snapKeys = Object.keys(snapshotOf(createRunner()));
    expect(snapKeys).not.toContain("boostRemainingS");
    expect(snapKeys).toContain("hp");
    expect(snapKeys).toContain("iFramesS");
    expect(snapKeys).toContain("slowmoRemainingS");
  });
});
