// Stage progression is deterministic in distance; honest declaration text comes later.
import type { StageConfig, StageState, Runner } from "./types";

/** Crossfade duration in seconds between two catalog stages. */
export const STAGE_TRANSITION_S = 4;

/** The eight fixed stages of a run, ordered by ascending milestone distance. */
export const STAGE_CATALOG: readonly StageConfig[] = [
  {
    id: "violet-drift",
    name: "Violet Drift",
    seed: 0x51e71,
    milestoneDistance: 0,
    composition: "spiral",
    palette: {
      base: "#06070F",
      clouds: ["#2E2058", "#6A3FD0", "#A84FE0"],
      core: "#EFE0FF",
      arm: "#B49AFF",
      starTint: "#F4F0FF",
    },
  },
  {
    id: "emerald-reach",
    name: "Emerald Reach",
    seed: 0xe3e9a1,
    milestoneDistance: 1200,
    composition: "ring",
    palette: {
      base: "#04120D",
      clouds: ["#0E4A38", "#22996B", "#3FDCA8"],
      core: "#E0FFF4",
      arm: "#8CFFD6",
      starTint: "#E8FFF6",
    },
  },
  {
    id: "ember-wastes",
    name: "Ember Wastes",
    seed: 0xe8be1,
    milestoneDistance: 3200,
    composition: "dustlane",
    palette: {
      base: "#150806",
      clouds: ["#4A1C12", "#A03A18", "#FF7A2E"],
      core: "#FFE8CC",
      arm: "#FFB070",
      starTint: "#FFF0E0",
    },
  },
  {
    id: "amber-shroud",
    name: "Amber Shroud",
    seed: 0xc0ffee,
    milestoneDistance: 4800,
    composition: "spiral",
    palette: {
      base: "#140F04",
      clouds: ["#5A3A0C", "#C98A1E", "#FFC84D"],
      core: "#FFF6DC",
      arm: "#FFD98A",
      starTint: "#FFF8E8",
    },
  },
  {
    id: "ice-hollow",
    name: "Ice Hollow",
    seed: 0x1ce801,
    milestoneDistance: 6000,
    composition: "twin",
    palette: {
      base: "#060B14",
      clouds: ["#1A3A5C", "#3A76B0", "#68B8E8"],
      core: "#FFFFFF",
      arm: "#C0E8FF",
      starTint: "#F0F8FF",
    },
  },
  {
    id: "rose-cascade",
    name: "Rose Cascade",
    seed: 0xf00d5,
    milestoneDistance: 9500,
    composition: "ring",
    palette: {
      base: "#150610",
      clouds: ["#5E1A44", "#C43E86", "#FF7AB8"],
      core: "#FFE9F4",
      arm: "#FFB3D8",
      starTint: "#FFF0F7",
    },
  },
  {
    id: "silver-veil",
    name: "Silver Veil",
    seed: 0x511e5,
    milestoneDistance: 14000,
    composition: "dustlane",
    palette: {
      base: "#0A0D14",
      clouds: ["#39435A", "#8E9BB4", "#D8E2F2"],
      core: "#FFFFFF",
      arm: "#EAF2FF",
      starTint: "#F8FBFF",
    },
  },
  {
    id: "event-horizon",
    name: "Event Horizon",
    seed: 0xdead0,
    milestoneDistance: 20000,
    composition: "ring",
    palette: {
      base: "#050308",
      clouds: ["#2A0E08", "#8A2E10", "#FF6A1E"],
      core: "#FFE0B8",
      arm: "#FF9A4D",
      starTint: "#FFEEDD",
    },
  },
];

let stageSingleton: StageState | null = null;
let lastRunT = 0;

/** Singleton stage tracker shared by the scene rig and tests. The first
 *  call starts settled on stage 0. */
export function getStageState(): StageState {
  if (stageSingleton === null) {
    stageSingleton = {
      index: 0,
      prevIndex: 0,
      transitionT: STAGE_TRANSITION_S,
    };
  }
  return stageSingleton;
}

/** Largest catalog index whose milestone distance is at or below
 *  distance, clamped to catalog bounds. Non-finite input returns 0. */
export function stageIndexAt(distance: number): number {
  if (!Number.isFinite(distance)) {
    return 0;
  }
  for (let i = STAGE_CATALOG.length - 1; i >= 0; i--) {
    if (distance >= STAGE_CATALOG[i].milestoneDistance) {
      return i;
    }
  }
  return 0;
}

function clampIndex(index: number): number {
  if (index < 0) {
    return 0;
  }
  if (index > STAGE_CATALOG.length - 1) {
    return STAGE_CATALOG.length - 1;
  }
  return index;
}

/** Advance the singleton stage state by dtS seconds. Forward milestones
 *  start a transition, running transitions tick toward
 *  STAGE_TRANSITION_S, and a decreasing runT resets the run to a settled
 *  stage 0. The singleton is mutated in place so held references stay
 *  valid and no allocation happens per call. */
export function advanceStages(r: Runner, dtS: number): void {
  if (!Number.isFinite(dtS) || dtS <= 0) {
    return;
  }
  if (!Number.isFinite(r.distance)) {
    return;
  }
  const state = getStageState();
  if (r.runT < lastRunT) {
    state.index = 0;
    state.prevIndex = 0;
    state.transitionT = STAGE_TRANSITION_S;
  }
  lastRunT = r.runT;
  const target = stageIndexAt(r.distance);
  if (target > state.index) {
    state.prevIndex = state.index;
    state.index = target;
    state.transitionT = 0;
  } else if (state.transitionT < STAGE_TRANSITION_S) {
    state.transitionT += dtS;
  }
  if (state.transitionT >= STAGE_TRANSITION_S) {
    state.transitionT = STAGE_TRANSITION_S;
    state.prevIndex = state.index;
  }
}

/** Crossfade progress in [0, 1]: 0 while settled, otherwise
 *  transitionT scaled by STAGE_TRANSITION_S. */
export function stageProgress(): number {
  const state = getStageState();
  if (state.prevIndex === state.index) {
    return 0;
  }
  const t = state.transitionT / STAGE_TRANSITION_S;
  if (t <= 0) {
    return 0;
  }
  if (t >= 1) {
    return 1;
  }
  return t;
}

/** Stage the scene should render now. */
export function currentStage(): StageConfig {
  return STAGE_CATALOG[clampIndex(getStageState().index)];
}

/** Stage being crossfaded away from; equals currentStage() when settled. */
export function previousStage(): StageConfig {
  return STAGE_CATALOG[clampIndex(getStageState().prevIndex)];
}

/** Per-stage accent tints consumed by the renderer: obstacle hostiles lerp
 *  toward `obstacle` (mixed 35% with their base color) and the dust streak
 *  lines lerp toward `dust`, both across the stage transition. Index-aligned
 *  with STAGE_CATALOG. */
export const STAGE_ACCENTS: readonly { obstacle: string; dust: string }[] = [
  { obstacle: "#9AA1AC", dust: "#F2F6FF" },
  { obstacle: "#93B8A8", dust: "#E8FFF4" },
  { obstacle: "#C4A496", dust: "#FFF0E2" },
  { obstacle: "#C9A45E", dust: "#FFF4DC" },
  { obstacle: "#A8BCD0", dust: "#EAF6FF" },
  { obstacle: "#C98BA8", dust: "#FFEAF4" },
  { obstacle: "#AEB8C8", dust: "#F4F8FF" },
  { obstacle: "#B08060", dust: "#FFE8D6" },
];

export function stageAccent(index: number): { obstacle: string; dust: string } {
  return STAGE_ACCENTS[clampIndex(index)];
}
