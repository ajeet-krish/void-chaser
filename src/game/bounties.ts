// Live trackable bounties for the Flight Director.
// Evaluates runner progress in real time and persists active/completed state in localStorage.

import type { BountyDef, BountyProgress, Runner } from "./types";

const BOUNTIES_STORAGE_KEY = "void-chaser:bounties";
const ACTIVE_COUNT = 3;

export const BOUNTY_POOL: readonly BountyDef[] = [
  {
    id: "crystal-rush",
    title: "Crystal Rush",
    description: "Collect 25 crystals in a single run",
    metric: "coins",
    target: 25,
    reward: 150,
  },
  {
    id: "combo-pilot",
    title: "Combo Pilot",
    description: "Reach a 3x crystal combo multiplier",
    metric: "maxCombo",
    target: 6,
    reward: 175,
  },
  {
    id: "daredevil",
    title: "Daredevil",
    description: "Score 4 near-miss grazes in one run",
    metric: "nearMisses",
    target: 4,
    reward: 200,
  },
  {
    id: "emerald-transit",
    title: "Emerald Transit",
    description: "Reach Emerald Reach at 1,200 distance",
    metric: "distance",
    target: 1200,
    reward: 150,
  },
  {
    id: "ember-run",
    title: "Deep Field Run",
    description: "Reach Ember Wastes at 3,200 distance",
    metric: "distance",
    target: 3200,
    reward: 350,
  },
  {
    id: "shielded-ace",
    title: "Shielded Ace",
    description: "Fly 1,000 distance with your shield intact",
    metric: "shieldedDistance",
    target: 1000,
    reward: 225,
  },
];

interface PersistedBounties {
  activeIds: string[];
  completedIds: string[];
}

const listeners = new Set<() => void>();
let hydrated = false;
let state: PersistedBounties = {
  activeIds: BOUNTY_POOL.slice(0, ACTIVE_COUNT).map((b) => b.id),
  completedIds: [],
};
let cachedSnapshot: BountyProgress[] = [];

function rebuildSnapshot(runner?: Runner, stageIndex = 0): void {
  const active = state.activeIds
    .map((id) => BOUNTY_POOL.find((b) => b.id === id))
    .filter((b): b is BountyDef => b !== undefined);

  cachedSnapshot = active.map((def) => {
    const completed = state.completedIds.includes(def.id);
    const current = completed
      ? def.target
      : measureMetric(def, runner, stageIndex);
    return {
      ...def,
      current: Math.min(def.target, Math.max(0, current)),
      completed,
    };
  });
}

function measureMetric(def: BountyDef, runner?: Runner, stageIndex = 0): number {
  if (!runner) {
    return 0;
  }
  switch (def.metric) {
    case "coins":
      return runner.coins;
    case "distance":
      return Math.floor(runner.distance);
    case "nearMisses":
      return runner.nearMissCount;
    case "maxCombo":
      return runner.combo;
    case "galaxyIndex":
      return stageIndex;
    case "shieldedDistance":
      return runner.shield ? Math.floor(runner.distance) : 0;
  }
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

function hydrate(): void {
  if (hydrated) {
    return;
  }
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    rebuildSnapshot();
    return;
  }
  hydrated = true;
  try {
    const raw = localStorage.getItem(BOUNTIES_STORAGE_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        const candidate = parsed as Partial<PersistedBounties>;
        if (Array.isArray(candidate.activeIds) && candidate.activeIds.length > 0) {
          const validActive = candidate.activeIds.filter(
            (id): id is string => typeof id === "string" && BOUNTY_POOL.some((b) => b.id === id),
          );
          if (validActive.length > 0) {
            state.activeIds = validActive.slice(0, ACTIVE_COUNT);
          }
        }
        if (Array.isArray(candidate.completedIds)) {
          state.completedIds = candidate.completedIds.filter(
            (id): id is string => typeof id === "string",
          );
        }
      }
    }
  } catch {
    // Ignore storage errors and keep defaults.
  }
  rebuildSnapshot();
}

function persist(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(BOUNTIES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures.
  }
}

export function subscribeBounties(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function bountiesSnapshot(): BountyProgress[] {
  hydrate();
  return cachedSnapshot;
}

/**
 * Evaluates active bounties against the live runner state.
 * Returns any newly completed bounties so the caller can award bonus points and SFX.
 */
export function evaluateBounties(runner: Runner, stageIndex: number): BountyDef[] {
  hydrate();
  if (runner.state !== "flying") {
    return [];
  }
  const newlyCompleted: BountyDef[] = [];
  let changed = false;

  for (const id of state.activeIds) {
    if (state.completedIds.includes(id)) {
      continue;
    }
    const def = BOUNTY_POOL.find((b) => b.id === id);
    if (!def) {
      continue;
    }
    const value = measureMetric(def, runner, stageIndex);
    if (value >= def.target) {
      state.completedIds = [...state.completedIds, def.id];
      newlyCompleted.push(def);
      changed = true;
    }
  }

  rebuildSnapshot(runner, stageIndex);
  if (changed) {
    persist();
  }
  emit();
  return newlyCompleted;
}

/** Rotates to a fresh set of 3 bounties and resets their completion state. */
export function rotateBounties(): void {
  hydrate();
  const nextSet = BOUNTY_POOL.filter((b) => !state.activeIds.includes(b.id));
  const picked = (nextSet.length >= ACTIVE_COUNT ? nextSet : BOUNTY_POOL).slice(0, ACTIVE_COUNT);
  state = {
    activeIds: picked.map((b) => b.id),
    completedIds: [],
  };
  persist();
  rebuildSnapshot();
  emit();
}
