// Ship selection state shared by the scene (model loading) and the HUD (fleet picker); no three.js imports, so both sides can depend on plain data. The picked id persists under a localStorage key and falls back to DEFAULT_SHIP_ID when missing or corrupt.

import type { ShipTrait } from "./types";

const SHIP_STORAGE_KEY = "voidchaser:ship";

export interface ShipOption {
  /** Stable persisted key; ids must not change across releases. */
  readonly id: string;
  /** Display name shown on the title screen fleet row. */
  readonly name: string;
  /** Filename under /models/, for example "ship-frog.glb". */
  readonly file: string;
  /** Scene scale; models are normalized to radius 1 and sit at the corridor center. */
  readonly scale: number;
  /**
   * Extra Y rotation in radians on top of ShipModel's base Math.PI/2, making
   * the model face the flight direction (-Z).
   */
  readonly rotationY: number;
  /** Local X position for the thruster cone. */
  readonly engineOffsetX: number;
  /** Signature gameplay perk for this vessel. */
  readonly trait: ShipTrait;
}

/**
 * The title screen fleet, in picker order. rotationY aligns each GLB's local
 * forward axis with the flight direction (-Z) on top of ShipModel's Math.PI/2
 * base; engineOffsetX sits along the flight-aligned tail axis.
 */
export const SHIP_FLEET: readonly ShipOption[] = [
  {
    id: "frog",
    name: "Finn the Frog",
    file: "ship-frog.glb",
    scale: 2.0,
    rotationY: Math.PI / 2,
    engineOffsetX: -1.1,
    trait: {
      id: "time-warp",
      label: "TIME WARP",
      summary: "+25% slow-motion duration",
      latSpeedMult: 1,
      slowmoDurationMult: 1.25,
      coinRadiusBonus: 0,
      coinValueBonus: 0,
      iFramesBonusS: 0,
      nearMissMult: 1,
    },
  },
  {
    id: "redpanda",
    name: "Rae the Red Panda",
    file: "ship-redpanda.glb",
    scale: 2.2,
    rotationY: Math.PI / 2,
    engineOffsetX: -1.1,
    trait: {
      id: "crystal-magnet",
      label: "CRYSTAL MAGNET",
      summary: "+0.65 crystal pickup reach",
      latSpeedMult: 1,
      slowmoDurationMult: 1,
      coinRadiusBonus: 0.65,
      coinValueBonus: 0,
      iFramesBonusS: 0,
      nearMissMult: 1,
    },
  },
  {
    id: "flamingo",
    name: "Fernando the Flamingo",
    file: "ship-flamingo.glb",
    scale: 2.4,
    rotationY: Math.PI / 2,
    engineOffsetX: -1.1,
    trait: {
      id: "nimble-wings",
      label: "NIMBLE WINGS",
      summary: "+15% lateral steering speed",
      latSpeedMult: 1.15,
      slowmoDurationMult: 1,
      coinRadiusBonus: 0,
      coinValueBonus: 0,
      iFramesBonusS: 0,
      nearMissMult: 1,
    },
  },
  {
    id: "bee",
    name: "Barbara the Bee",
    file: "ship-bee.glb",
    scale: 1.8,
    rotationY: Math.PI / 2,
    engineOffsetX: -1.1,
    trait: {
      id: "golden-harvest",
      label: "GOLDEN HARVEST",
      summary: "+2 bonus points per crystal",
      latSpeedMult: 1,
      slowmoDurationMult: 1,
      coinRadiusBonus: 0,
      coinValueBonus: 2,
      iFramesBonusS: 0,
      nearMissMult: 1,
    },
  },
  {
    id: "liz",
    name: "Spaceship",
    file: "ship-liz.glb",
    scale: 2.0,
    rotationY: Math.PI / 2,
    engineOffsetX: -1.1,
    trait: {
      id: "reinforced-hull",
      label: "REINFORCED HULL",
      summary: "+0.5s post-hit invulnerability",
      latSpeedMult: 1,
      slowmoDurationMult: 1,
      coinRadiusBonus: 0,
      coinValueBonus: 0,
      iFramesBonusS: 0.5,
      nearMissMult: 1,
    },
  },
  {
    id: "liz-2",
    name: "Spaceship II",
    file: "ship-liz-2.glb",
    scale: 2.2,
    rotationY: Math.PI / 2,
    engineOffsetX: -1.1,
    trait: {
      id: "slipstream",
      label: "SLIPSTREAM",
      summary: "+20% near-miss graze bonus",
      latSpeedMult: 1,
      slowmoDurationMult: 1,
      coinRadiusBonus: 0,
      coinValueBonus: 0,
      iFramesBonusS: 0,
      nearMissMult: 1.2,
    },
  },
  {
    id: "xwing",
    name: "T-65 X-Wing",
    file: "ship-xwing.glb",
    scale: 2.6,
    rotationY: Math.PI,
    engineOffsetX: -1.1,
    trait: {
      id: "ace-handling",
      label: "ACE HANDLING",
      summary: "+10% agility & +0.35 crystal reach",
      latSpeedMult: 1.1,
      slowmoDurationMult: 1,
      coinRadiusBonus: 0.35,
      coinValueBonus: 0,
      iFramesBonusS: 0,
      nearMissMult: 1,
    },
  },
];

export const DEFAULT_SHIP_ID = "frog";

const listeners = new Set<() => void>();

/** Session-selection id; the fallback whenever storage is missing or corrupt. */
let selectedId = DEFAULT_SHIP_ID;
let hydrated = false;

function emit(): void {
  listeners.forEach((listener) => listener());
}

function findShip(id: string): ShipOption | null {
  return SHIP_FLEET.find((ship) => ship.id === id) ?? null;
}

function defaultShip(): ShipOption {
  return findShip(DEFAULT_SHIP_ID) ?? SHIP_FLEET[0];
}

function currentShip(): ShipOption {
  return findShip(selectedId) ?? defaultShip();
}

/**
 * Reads the persisted id once per browser session. On the server or when
 * storage is unavailable the store stays unloaded, so a later browser-side
 * call can still hydrate. Never throws.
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
    const raw = localStorage.getItem(SHIP_STORAGE_KEY);
    if (raw !== null && findShip(raw) !== null) {
      selectedId = raw;
    }
  } catch {
    // Storage blocked; the default stays selected.
  }
}

function persist(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(SHIP_STORAGE_KEY, selectedId);
  } catch {
    // Storage blocked; the session keeps the selection.
  }
}

/**
 * Returns the current fleet pick, validating the persisted id against
 * SHIP_FLEET and falling back to DEFAULT_SHIP_ID when it is missing or
 * corrupt. Never throws.
 */
export function getSelectedShip(): ShipOption {
  hydrate();
  return currentShip();
}

/**
 * Selects a fleet entry by id and persists it; unknown ids are ignored. A
 * no-op on the server when localStorage is unavailable.
 */
export function setSelectedShip(id: string): void {
  const ship = findShip(id);
  if (ship === null) {
    return;
  }
  hydrate();
  if (selectedId === ship.id) {
    return;
  }
  selectedId = ship.id;
  persist();
  emit();
}

export function subscribeShip(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * getSnapshot for useSyncExternalStore: always returns the same SHIP_FLEET
 * entry object for the same selection, never a copy, so reference equality
 * holds across calls.
 */
export function shipSnapshot(): ShipOption {
  hydrate();
  return currentShip();
}

/**
 * Steps one fleet entry in the given direction with wraparound, persists the
 * move, and returns the new pick.
 */
export function cycleShip(direction: 1 | -1): ShipOption {
  hydrate();
  const count = SHIP_FLEET.length;
  const index = SHIP_FLEET.findIndex((ship) => ship.id === selectedId);
  const from = index < 0 ? 0 : index;
  const next = SHIP_FLEET[(from + direction + count) % count];
  setSelectedShip(next.id);
  return next;
}
