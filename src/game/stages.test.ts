// Phase 5.7 A1: tests for the stage system (src/game/stages.ts).
//
// stages.ts keeps module-level singleton state (stageSingleton + lastRunT),
// so every test that exercises getStageState/advanceStages starts from a
// pristine module instance: freshGame() does vi.resetModules() + dynamic
// imports of both stages.ts and runner.ts, the same isolation pattern
// score.test.ts uses for score.ts session state.
//
// Runner driving approach: tests use a real Runner from createRunner() and
// set r.distance / r.runT fields directly instead of stepping with
// stepRunner. Direct assignment keeps milestone crossings exact (1199 vs
// 1200 must be distinguishable) and fast; stepRunner's speed ramp would need
// hundreds of ticks to reach the first milestone and could never land on a
// milestone boundary. r.runT is advanced alongside every advanceStages call
// so the runT < lastRunT restart guard behaves as it does in production.
//
// Every assertion below was verified against actual production behavior
// first (scratch probes, since deleted); deviations from the test spec are
// called out in comments and reported in docs/tests.md Phase 5.7 A1.
import { describe, expect, it, vi } from "vitest";

type StagesModule = typeof import("./stages");
type RunnerModule = typeof import("./runner");

/** Fully fresh game world: both modules re-evaluated so stageSingleton,
 *  lastRunT and the runner registry start pristine. */
async function freshGame(): Promise<{ stages: StagesModule; runner: RunnerModule }> {
  vi.resetModules();
  const stages = await import("./stages");
  const runner = await import("./runner");
  return { stages, runner };
}

/** Six-digit hex color literal, e.g. #05060F. */
const HEX6 = /^#[0-9A-Fa-f]{6}$/;

const ALLOWED_COMPOSITIONS: ReadonlySet<string> = new Set([
  "spiral", "ring", "dustlane", "twin",
]);

// ---------------------------------------------------------------------------
// 1. Catalog integrity
// ---------------------------------------------------------------------------
describe("stage catalog integrity", () => {
  it("has exactly 8 entries with the pinned ids and milestone distances", async () => {
    const { stages } = await freshGame();
    expect(stages.STAGE_CATALOG).toHaveLength(8);
    expect(stages.STAGE_ACCENTS).toHaveLength(stages.STAGE_CATALOG.length);
    expect(stages.STAGE_CATALOG.map((s) => s.id)).toEqual([
      "violet-drift", "emerald-reach", "ember-wastes", "amber-shroud",
      "ice-hollow", "rose-cascade", "silver-veil", "event-horizon",
    ]);
    expect(stages.STAGE_CATALOG.map((s) => s.name)).toEqual([
      "Violet Drift", "Emerald Reach", "Ember Wastes", "Amber Shroud",
      "Ice Hollow", "Rose Cascade", "Silver Veil", "Event Horizon",
    ]);
    expect(stages.STAGE_CATALOG.map((s) => s.milestoneDistance)).toEqual([
      0, 1200, 3200, 4800, 6000, 9500, 14000, 20000,
    ]);
    expect(stages.STAGE_TRANSITION_S).toBe(4);
  });

  it("milestone distances start at 0 and are strictly increasing", async () => {
    const { stages } = await freshGame();
    const milestones = stages.STAGE_CATALOG.map((s) => s.milestoneDistance);
    expect(milestones[0]).toBe(0);
    for (let i = 1; i < milestones.length; i++) {
      expect(
        milestones[i],
        `milestone ${i} (${milestones[i]}) must exceed milestone ${i - 1} (${milestones[i - 1]})`,
      ).toBeGreaterThan(milestones[i - 1]);
    }
  });

  it("ids are unique", async () => {
    const { stages } = await freshGame();
    const ids = stages.STAGE_CATALOG.map((s) => s.id);
    for (const id of ids) expect(id.length).toBeGreaterThan(0);
    expect(new Set(ids).size, "duplicate stage ids").toBe(ids.length);
  });

  it("compositions stay within {spiral, ring, dustlane, twin} and all four are used", async () => {
    const { stages } = await freshGame();
    for (const s of stages.STAGE_CATALOG) {
      expect(
        ALLOWED_COMPOSITIONS.has(s.composition),
        `${s.id} has out-of-contract composition ${s.composition}`,
      ).toBe(true);
    }
    expect(new Set(stages.STAGE_CATALOG.map((s) => s.composition)).size).toBe(4);
  });

  it("every palette has hex base/core/arm/starTint strings and a 3-array of hex clouds", async () => {
    const { stages } = await freshGame();
    for (const s of stages.STAGE_CATALOG) {
      for (const key of ["base", "core", "arm", "starTint"] as const) {
        const value = s.palette[key];
        expect(typeof value, `${s.id}.palette.${key} type`).toBe("string");
        expect(value, `${s.id}.palette.${key} = ${value}`).toMatch(HEX6);
      }
      expect(Array.isArray(s.palette.clouds), `${s.id}.palette.clouds array`).toBe(true);
      expect(s.palette.clouds, `${s.id}.palette.clouds length`).toHaveLength(3);
      s.palette.clouds.forEach((cloud, i) => {
        expect(typeof cloud, `${s.id}.palette.clouds[${i}] type`).toBe("string");
        expect(cloud, `${s.id}.palette.clouds[${i}] = ${cloud}`).toMatch(HEX6);
      });
    }
  });

  it("seeds are distinct finite numbers", async () => {
    const { stages } = await freshGame();
    const seeds = stages.STAGE_CATALOG.map((s) => s.seed);
    for (const seed of seeds) {
      expect(typeof seed, `seed ${seed} type`).toBe("number");
      expect(Number.isFinite(seed), `seed ${seed} finite`).toBe(true);
    }
    expect(new Set(seeds).size, "duplicate seeds").toBe(seeds.length);
  });
});

// ---------------------------------------------------------------------------
// 2. stageIndexAt
// ---------------------------------------------------------------------------
describe("stageIndexAt", () => {
  it("maps distances to milestone indices at and around every boundary", async () => {
    const { stages } = await freshGame();
    expect(stages.stageIndexAt(0)).toBe(0);
    expect(stages.stageIndexAt(1199)).toBe(0);
    expect(stages.stageIndexAt(1200)).toBe(1);
    expect(stages.stageIndexAt(3199)).toBe(1);
    expect(stages.stageIndexAt(3200)).toBe(2);
    expect(stages.stageIndexAt(4799)).toBe(2);
    expect(stages.stageIndexAt(4800)).toBe(3);
    expect(stages.stageIndexAt(5999)).toBe(3);
    expect(stages.stageIndexAt(6000)).toBe(4);
    expect(stages.stageIndexAt(9499)).toBe(4);
    expect(stages.stageIndexAt(9500)).toBe(5);
    expect(stages.stageIndexAt(13999)).toBe(5);
    expect(stages.stageIndexAt(14000)).toBe(6);
    expect(stages.stageIndexAt(19999)).toBe(6);
    expect(stages.stageIndexAt(20000)).toBe(7);
    expect(stages.stageIndexAt(999999)).toBe(7);
  });

  it("returns 0 for negative, NaN and infinite distances (verified actual behavior)", async () => {
    const { stages } = await freshGame();
    // Negative distances fall through the milestone scan to the lower clamp
    // of 0 (expected). Non-finite inputs hit the documented
    // Number.isFinite guard and return 0 as well; note +Infinity returns 0,
    // not the last index, because the guard runs before the scan. Production
    // never feeds non-finite distance here: advanceStages guards it first.
    expect(stages.stageIndexAt(-1)).toBe(0);
    expect(stages.stageIndexAt(-1e9)).toBe(0);
    expect(stages.stageIndexAt(NaN)).toBe(0);
    expect(stages.stageIndexAt(Infinity)).toBe(0);
    expect(stages.stageIndexAt(-Infinity)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 3. advanceStages transitions
// ---------------------------------------------------------------------------
describe("advanceStages transitions", () => {
  it("crossing 1200 from settled stage 0 sets index 1, prevIndex 0, transitionT 0", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();

    // Fresh singleton starts settled on stage 0: prevIndex === index, clock full.
    expect({ ...stages.getStageState() }).toEqual({
      index: 0, prevIndex: 0, transitionT: stages.STAGE_TRANSITION_S,
    });
    expect(stages.stageProgress()).toBe(0);

    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.05);

    expect({ ...stages.getStageState() }).toEqual({
      index: 1, prevIndex: 0, transitionT: 0,
    });
  });

  it("settles after 4 s of dt (32 x 0.125): prevIndex === index === 1, clock at cap, progress 0", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();
    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.125);

    for (let i = 0; i < 32; i++) {
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
    }

    expect({ ...stages.getStageState() }).toEqual({
      index: 1, prevIndex: 1, transitionT: stages.STAGE_TRANSITION_S,
    });
    // Production contract: stageProgress() reports 0 while settled
    // (prevIndex === index short-circuit). The test spec's "stageProgress 1"
    // at settle conflicts with its own requirement 5 ("0 when settled");
    // production implements 0, verified by probe. The clock reaching
    // STAGE_TRANSITION_S is asserted above via transitionT.
    expect(stages.stageProgress()).toBe(0);
    expect(stages.currentStage().id).toBe("emerald-reach");
    expect(stages.previousStage().id).toBe("emerald-reach");
  });

  it("float boundary: 80 x 0.05 accumulates to 3.999999999999994 (not settled); the 81st tick settles", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();
    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.05);

    for (let i = 0; i < 80; i++) {
      r.runT += 0.05;
      stages.advanceStages(r, 0.05);
    }

    // Verified actual behavior: 80 additions of 0.05 land 6e-15 below the
    // 4 s cap, so the task spec's "80 x 0.05 settles" is off by one tick.
    const at80 = { ...stages.getStageState() };
    expect(at80.transitionT).toBe(3.999999999999994);
    expect(at80.transitionT).toBeLessThan(stages.STAGE_TRANSITION_S);
    expect(at80.index).toBe(1);
    expect(at80.prevIndex).toBe(0); // still mid-transition
    expect(stages.stageProgress()).toBeCloseTo(1, 12); // 0.9999999999999984

    // Tick 81 crosses the cap: settles and clamps to exactly 4.
    r.runT += 0.05;
    stages.advanceStages(r, 0.05);
    expect({ ...stages.getStageState() }).toEqual({
      index: 1, prevIndex: 1, transitionT: 4,
    });
    expect(stages.stageProgress()).toBe(0);
  });

  it("never moves the index backward when distance decreases within a run", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();

    // Reach settled stage 2 (stage 2 starts at 3200 in playtest round 3).
    r.distance = 3200;
    r.runT = 1;
    stages.advanceStages(r, 0.125);
    for (let i = 0; i < 32; i++) {
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
    }
    expect(stages.getStageState().index).toBe(2);

    // Manually lower distance across every lower milestone; runT keeps
    // increasing so the restart guard stays quiet. Index must never regress.
    for (const d of [3199, 1199, 100, 0]) {
      r.distance = d;
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
      expect(
        stages.getStageState().index,
        `distance ${d} must not lower the stage index`,
      ).toBe(2);
    }
    expect({ ...stages.getStageState() }).toEqual({
      index: 2, prevIndex: 2, transitionT: stages.STAGE_TRANSITION_S,
    });

    // Also lower distance mid-crossfade: the in-flight transition keeps
    // ticking toward stage 4, index and prevIndex never go backward.
    r.distance = 6000;
    r.runT += 0.125;
    stages.advanceStages(r, 0.125);
    expect({ ...stages.getStageState() }).toEqual({ index: 4, prevIndex: 2, transitionT: 0 });

    r.distance = 0;
    r.runT += 0.125;
    stages.advanceStages(r, 0.125);
    const mid = stages.getStageState();
    expect(mid.index).toBe(4);
    expect(mid.prevIndex).toBe(2);
    expect(mid.transitionT).toBeCloseTo(0.125, 12);

    // And it still completes the forward transition at stage 4.
    for (let i = 0; i < 31; i++) {
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
    }
    expect({ ...stages.getStageState() }).toEqual({
      index: 4, prevIndex: 4, transitionT: stages.STAGE_TRANSITION_S,
    });
  });
});

// ---------------------------------------------------------------------------
// 4. Restart reset
// ---------------------------------------------------------------------------
describe("advanceStages restart reset", () => {
  it("a restart (runT decreasing, distance back to 0) from a mid-transition resets to settled stage 0", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();

    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.125);
    r.runT += 0.125;
    stages.advanceStages(r, 0.125);
    expect({ ...stages.getStageState() }).toEqual({ index: 1, prevIndex: 0, transitionT: 0.125 });

    runner.restart(r); // production restart: runT 0, distance 0, state ready
    expect(r.runT).toBe(0);
    expect(r.distance).toBe(0);
    stages.advanceStages(r, 0.05);

    expect({ ...stages.getStageState() }).toEqual({
      index: 0, prevIndex: 0, transitionT: stages.STAGE_TRANSITION_S,
    });
    expect(stages.stageProgress()).toBe(0);
    expect(stages.currentStage().id).toBe("violet-drift");
    expect(stages.previousStage().id).toBe("violet-drift");
  });

  it("a restart from a later settled stage also resets to settled stage 0", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();

    r.distance = 6000;
    r.runT = 1;
    stages.advanceStages(r, 0.125);
    for (let i = 0; i < 32; i++) {
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
    }
    expect(stages.getStageState().index).toBe(4);

    runner.restart(r);
    stages.advanceStages(r, 0.05);

    expect({ ...stages.getStageState() }).toEqual({
      index: 0, prevIndex: 0, transitionT: stages.STAGE_TRANSITION_S,
    });
    expect(stages.currentStage().id).toBe("violet-drift");
  });
});

// ---------------------------------------------------------------------------
// 5. stageProgress
// ---------------------------------------------------------------------------
describe("stageProgress", () => {
  it("is 0 when settled: fresh singleton and after a completed transition", async () => {
    const { stages, runner } = await freshGame();
    expect(stages.stageProgress()).toBe(0); // initial {0, 0, 4}

    const r = runner.createRunner();
    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.125);
    for (let i = 0; i < 32; i++) {
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
    }
    const s = stages.getStageState();
    expect(s.prevIndex).toBe(s.index); // settled
    expect(stages.stageProgress()).toBe(0);
  });

  it("ramps strictly within (0, 1) mid-transition, increasing every tick", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();
    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.125);
    // At the exact transition start transitionT is 0, so the low clamp reads 0.
    expect(stages.stageProgress()).toBe(0);

    const samples: number[] = [];
    for (let i = 0; i < 31; i++) {
      r.runT += 0.125;
      stages.advanceStages(r, 0.125);
      samples.push(stages.stageProgress());
    }
    for (const p of samples) {
      expect(p).toBeGreaterThan(0);
      expect(p).toBeLessThan(1);
    }
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i], `sample ${i} must exceed sample ${i - 1}`).toBeGreaterThan(samples[i - 1]);
    }
    expect(samples[samples.length - 1]).toBe(0.96875); // 3.875 / 4
    expect(stages.getStageState().transitionT).toBe(3.875);
    expect(stages.getStageState().prevIndex).toBe(0); // still mid-transition
  });

  it("clamps to exactly 1 at/after STAGE_TRANSITION_S while prevIndex !== index", async () => {
    const { stages } = await freshGame();
    // The upper clamp is only reachable by writing the shared state directly:
    // advanceStages settles (prevIndex = index) in the same call that brings
    // transitionT to the cap, so production consumers never observe progress
    // 1 in normal flow. White-box check of the documented clamp.
    const s = stages.getStageState();
    s.index = 1;
    s.prevIndex = 0;

    s.transitionT = stages.STAGE_TRANSITION_S;
    expect(stages.stageProgress()).toBe(1);

    s.transitionT = stages.STAGE_TRANSITION_S + 55;
    expect(stages.stageProgress()).toBe(1); // clamped, never > 1

    s.transitionT = 0;
    expect(stages.stageProgress()).toBe(0); // low clamp at transition start
  });
});

// ---------------------------------------------------------------------------
// 6. Determinism
// ---------------------------------------------------------------------------
interface ScriptStep {
  distance: number;
  runT: number;
  dt: number;
}

interface Checkpoint {
  index: number;
  prevIndex: number;
  transitionT: number;
  progress: number;
  current: string;
  previous: string;
}

/** Scripted run exercising: baseline, boundary approach, crossing, a 2 s
 *  partial crossfade, a re-cross while that crossfade is in flight, settling,
 *  a forward-only distance dip, a restart (runT drop), a multi-stage jump,
 *  and the 81-tick settle at 0.05. runT is monotonic per phase; the single
 *  drop is the deliberate restart. */
function buildScript(): ScriptStep[] {
  const steps: ScriptStep[] = [];
  steps.push({ distance: 0, runT: 0, dt: 0.05 });
  steps.push({ distance: 1199, runT: 1, dt: 0.05 });
  steps.push({ distance: 1200, runT: 2, dt: 0.05 }); // cross -> stage 1
  let t = 2;
  for (let i = 0; i < 40; i++) {
    t += 0.05;
    steps.push({ distance: 1200, runT: t, dt: 0.05 }); // 2 s, mid-crossfade
  }
  t += 1;
  steps.push({ distance: 3200, runT: t, dt: 0.05 }); // re-cross -> stage 2
  for (let i = 0; i < 33; i++) {
    t += 0.125;
    steps.push({ distance: 3200, runT: t, dt: 0.125 }); // settle stage 2
  }
  t += 1;
  steps.push({ distance: 100, runT: t, dt: 0.125 }); // forward-only dip
  steps.push({ distance: 0, runT: 0, dt: 0.05 }); // restart: runT drops
  steps.push({ distance: 0, runT: 0.05, dt: 0.05 });
  steps.push({ distance: 6000, runT: 1, dt: 0.05 }); // multi-stage jump -> 4
  t = 1;
  for (let i = 0; i < 81; i++) {
    t += 0.05;
    steps.push({ distance: 6000, runT: t, dt: 0.05 }); // 81-tick settle
  }
  return steps;
}

function runScript(stages: StagesModule, runner: RunnerModule, script: ScriptStep[]): Checkpoint[] {
  const r = runner.createRunner();
  const trail: Checkpoint[] = [];
  for (const step of script) {
    r.distance = step.distance;
    r.runT = step.runT;
    stages.advanceStages(r, step.dt);
    const s = stages.getStageState();
    trail.push({
      index: s.index,
      prevIndex: s.prevIndex,
      transitionT: s.transitionT,
      progress: stages.stageProgress(),
      current: stages.currentStage().id,
      previous: stages.previousStage().id,
    });
  }
  return trail;
}

describe("determinism", () => {
  it("same scripted distance/dt sequence from two fresh runners yields identical state trajectories", async () => {
    const script = buildScript();

    const worldA = await freshGame();
    const trailA = runScript(worldA.stages, worldA.runner, script);

    const worldB = await freshGame();
    const trailB = runScript(worldB.stages, worldB.runner, script);

    expect(trailB).toEqual(trailA);

    // Sanity: the script is non-trivial and exercised multiple stage
    // crossings, a multi-stage jump that skips index 3, plus a restart.
    expect(trailA).toHaveLength(script.length);
    expect(new Set(trailA.map((c) => c.index))).toEqual(new Set([0, 1, 2, 4]));
    expect(trailA.some((c) => c.prevIndex !== c.index)).toBe(true); // saw crossfades
    expect(trailA.some((c) => c.progress > 0 && c.progress < 1)).toBe(true); // saw mid-transition progress
    expect(trailA.some((c, i) => i > 0 && c.index === 0 && trailA[i - 1].index !== 0)).toBe(true); // restart observed
    expect(trailA[trailA.length - 1]).toEqual({
      index: 4, prevIndex: 4, transitionT: 4, progress: 0,
      current: "ice-hollow", previous: "ice-hollow",
    });
  });
});

// ---------------------------------------------------------------------------
// 7. Non-finite guards
// ---------------------------------------------------------------------------
describe("advanceStages non-finite guards", () => {
  it("NaN, infinite, zero or negative dt leaves the stage state unchanged", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();

    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.05); // cross -> {1, 0, 0}
    stages.advanceStages(r, 0.05); // tick -> {1, 0, 0.05}
    const before = { ...stages.getStageState() };
    expect(before).toEqual({ index: 1, prevIndex: 0, transitionT: 0.05 });

    stages.advanceStages(r, NaN);
    expect({ ...stages.getStageState() }, "NaN dt").toEqual(before);
    stages.advanceStages(r, Infinity);
    expect({ ...stages.getStageState() }, "Infinity dt").toEqual(before);
    stages.advanceStages(r, -Infinity);
    expect({ ...stages.getStageState() }, "-Infinity dt").toEqual(before);
    stages.advanceStages(r, 0);
    stages.advanceStages(r, -1);
    expect({ ...stages.getStageState() }, "zero/negative dt").toEqual(before);
    expect(stages.stageProgress()).toBe(0.0125); // 0.05 / 4, unchanged

    // A valid tick afterwards resumes the same transition (state not poisoned).
    r.runT += 0.05;
    stages.advanceStages(r, 0.05);
    expect(stages.getStageState().transitionT).toBeGreaterThan(before.transitionT);
    expect(stages.getStageState().index).toBe(1);
  });

  it("NaN or infinite distance leaves the stage state unchanged", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();

    r.distance = 1200;
    r.runT = 1;
    stages.advanceStages(r, 0.05);
    stages.advanceStages(r, 0.05);
    const before = { ...stages.getStageState() };

    r.distance = NaN;
    r.runT += 0.05;
    stages.advanceStages(r, 0.05);
    expect({ ...stages.getStageState() }, "NaN distance").toEqual(before);

    r.distance = Infinity;
    r.runT += 0.05;
    stages.advanceStages(r, 0.05);
    expect({ ...stages.getStageState() }, "Infinity distance").toEqual(before);

    // Restoring a finite distance resumes the same in-flight transition.
    r.distance = 1200;
    r.runT += 0.05;
    stages.advanceStages(r, 0.05);
    const after = stages.getStageState();
    expect(after.index).toBe(1);
    expect(after.prevIndex).toBe(0);
    expect(after.transitionT).toBeGreaterThan(before.transitionT);
  });
});

// ---------------------------------------------------------------------------
// 8. Snapshot consumers
// ---------------------------------------------------------------------------
describe("snapshot consumers", () => {
  it("currentStage/previousStage return catalog entries matching state indices, never undefined", async () => {
    const { stages, runner } = await freshGame();
    const r = runner.createRunner();
    const catalog = stages.STAGE_CATALOG;

    // Fresh singleton settled on stage 0.
    expect(stages.currentStage()).toBe(catalog[0]);
    expect(stages.previousStage()).toBe(catalog[0]);
    expect(stages.currentStage()).toBeDefined();
    expect(stages.previousStage()).toBeDefined();

    // Walk forward through every milestone: mid-crossfade pair, then settled pair.
    let expectedIndex = 0;
    for (const milestone of [1200, 3200, 4800, 6000, 9500, 14000, 20000]) {
      r.distance = milestone;
      r.runT += 1;
      stages.advanceStages(r, 0.125); // cross
      expectedIndex += 1;
      const midState = stages.getStageState();
      expect(midState.index).toBe(expectedIndex);
      expect(midState.prevIndex).toBe(expectedIndex - 1);
      expect(midState.transitionT).toBe(0);
      expect(stages.currentStage(), `mid-cross current for ${milestone}`).toBe(catalog[expectedIndex]);
      expect(stages.previousStage(), `mid-cross previous for ${milestone}`).toBe(catalog[expectedIndex - 1]);

      for (let i = 0; i < 32; i++) {
        r.runT += 0.125;
        stages.advanceStages(r, 0.125); // settle
      }
      expect(stages.currentStage(), `settled current for ${milestone}`).toBe(catalog[expectedIndex]);
      expect(stages.previousStage(), `settled previous for ${milestone}`).toBe(catalog[expectedIndex]);
      expect(stages.currentStage()).toBeDefined();
      expect(stages.previousStage()).toBeDefined();
    }
    expect(stages.getStageState().index).toBe(7);

    // Out-of-range indices clamp to catalog bounds instead of returning undefined.
    const s = stages.getStageState();
    s.index = 99;
    s.prevIndex = -5;
    expect(stages.currentStage()).toBe(catalog[catalog.length - 1]);
    expect(stages.previousStage()).toBe(catalog[0]);
    expect(stages.currentStage()).toBeDefined();
    expect(stages.previousStage()).toBeDefined();
  });
});
