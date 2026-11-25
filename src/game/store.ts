// Observable game store: snapshot singleton, React binding, event log,
// discovery persistence, and the flight simulation tick.

import { useSyncExternalStore } from "react";
import type { GameSnapshot, GameStore, GameEvent, ControlIntent } from "./types";

const MU_EARTH = 398600.4418;

const MAX_EVENT_COUNT = 200;
const MAX_TICK_DT_S = 0.1;
const THRUST_ACCEL_KMS2 = 0.02;
const FUEL_RATE_KGS = 6;
const DISCOVERIES_KEY = "starfarer:discoveries";
const WARP_STANDOFF_KM = 2000;
const DEFAULT_BODY_RADIUS_KM = 6371;

const BODY_RADIUS_KM: Record<string, number> = {
  sun: 696340,
  mercury: 2439,
  venus: 6051,
  earth: 6371,
  moon: 1737,
  mars: 3389,
  jupiter: 69911,
  saturn: 58232,
};

type Vec3 = [number, number, number];

interface TrajectoryStep {
  posKm: Vec3;
  velKms: Vec3;
}

let currentSnapshot: GameSnapshot = {
  tS: 0,
  ship: {
    posKm: [6771, 0, 0],
    velKms: [0, 7.7, 0],
    massKg: 12000,
    fuelKg: 8000,
    throttle: 0,
  },
  targetId: "earth",
  hoverId: null,
  warp: 1,
  mode: "flight",
  assist: "prograde",
  discoveries: [],
  missionId: null,
};

const listeners = new Set<() => void>();

export const gameStore: GameStore = {
  get(): GameSnapshot {
    return currentSnapshot;
  },
  set(patch: Partial<GameSnapshot>): void {
    currentSnapshot = { ...currentSnapshot, ...patch };
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useGame(): GameSnapshot {
  return useSyncExternalStore(gameStore.subscribe, gameStore.get, gameStore.get);
}

export const gameEvents: GameEvent[] = [];

let nextEventId = 0;

export function logEvent(kind: GameEvent["kind"], label: string, detail: string): void {
  const id = `evt-${nextEventId}`;
  nextEventId += 1;
  const event: GameEvent = {
    id,
    tS: gameStore.get().tS,
    kind,
    label,
    detail,
  };
  gameEvents.push(event);
  if (gameEvents.length > MAX_EVENT_COUNT) {
    gameEvents.splice(0, gameEvents.length - MAX_EVENT_COUNT);
  }
}

export function addDiscovery(id: string): boolean {
  const discoveries = gameStore.get().discoveries;
  if (discoveries.includes(id)) {
    return false;
  }
  const nextDiscoveries = [...discoveries, id];
  gameStore.set({ discoveries: nextDiscoveries });
  try {
    localStorage.setItem(DISCOVERIES_KEY, JSON.stringify(nextDiscoveries));
  } catch {
    // Storage can be unavailable; the discovery stays in memory.
  }
  logEvent("discovery", id, "First visit logged");
  return true;
}

export function loadDiscoveries(): void {
  try {
    const raw = localStorage.getItem(DISCOVERIES_KEY);
    if (raw === null) {
      return;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return;
    }
    const discoveries = parsed.filter(
      (item): item is string => typeof item === "string",
    );
    gameStore.set({ discoveries });
  } catch {
    // Malformed or missing storage keeps the current discoveries.
  }
}

export function setAssist(assist: ControlIntent): void {
  gameStore.set({ assist });
  logEvent("director", assist, `Assist mode set to ${assist}`);
}

function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function vecScale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function vecWeightedSum(a: Vec3, b: Vec3, c: Vec3, d: Vec3): Vec3 {
  return [
    a[0] + 2 * b[0] + 2 * c[0] + d[0],
    a[1] + 2 * b[1] + 2 * c[1] + d[1],
    a[2] + 2 * b[2] + 2 * c[2] + d[2],
  ];
}

function gravityAccel(posKm: Vec3): Vec3 {
  const r2 = posKm[0] * posKm[0] + posKm[1] * posKm[1] + posKm[2] * posKm[2];
  const r = Math.sqrt(r2);
  if (!Number.isFinite(r) || r <= 0) {
    return [0, 0, 0];
  }
  const scale = -MU_EARTH / (r2 * r);
  return [scale * posKm[0], scale * posKm[1], scale * posKm[2]];
}

function rk4Step(posKm: Vec3, velKms: Vec3, dtS: number): TrajectoryStep {
  const k1p = velKms;
  const k1v = gravityAccel(posKm);

  const p2 = vecAdd(posKm, vecScale(k1p, dtS * 0.5));
  const v2 = vecAdd(velKms, vecScale(k1v, dtS * 0.5));
  const k2p = v2;
  const k2v = gravityAccel(p2);

  const p3 = vecAdd(posKm, vecScale(k2p, dtS * 0.5));
  const v3 = vecAdd(velKms, vecScale(k2v, dtS * 0.5));
  const k3p = v3;
  const k3v = gravityAccel(p3);

  const p4 = vecAdd(posKm, vecScale(k3p, dtS));
  const v4 = vecAdd(velKms, vecScale(k3v, dtS));
  const k4p = v4;
  const k4v = gravityAccel(p4);

  const posDelta = vecScale(vecWeightedSum(k1p, k2p, k3p, k4p), dtS / 6);
  const velDelta = vecScale(vecWeightedSum(k1v, k2v, k3v, k4v), dtS / 6);

  return {
    posKm: vecAdd(posKm, posDelta),
    velKms: vecAdd(velKms, velDelta),
  };
}

function assistAccel(
  assist: ControlIntent,
  velKms: Vec3,
  throttle: number,
): Vec3 {
  if (assist === "none" || assist === "target") {
    return [0, 0, 0];
  }
  const speedSq =
    velKms[0] * velKms[0] + velKms[1] * velKms[1] + velKms[2] * velKms[2];
  const speed = Math.sqrt(speedSq);
  if (!Number.isFinite(speed) || speed <= 0) {
    return [0, 0, 0];
  }
  const direction = assist === "prograde" ? 1 : -1;
  const magnitude = (direction * throttle * THRUST_ACCEL_KMS2) / speed;
  return [
    velKms[0] * magnitude,
    velKms[1] * magnitude,
    velKms[2] * magnitude,
  ];
}

export function tickGame(dtS: number): void {
  if (!Number.isFinite(dtS) || dtS <= 0 || dtS > MAX_TICK_DT_S) {
    return;
  }
  const dt = dtS;
  const snapshot = gameStore.get();
  const { ship } = snapshot;

  const step = rk4Step(ship.posKm, ship.velKms, dt);

  let velKms = step.velKms;
  if (ship.throttle > 0 && ship.fuelKg > 0) {
    const thrust = assistAccel(snapshot.assist, ship.velKms, ship.throttle);
    velKms = vecAdd(step.velKms, vecScale(thrust, dt));
  }

  const fuelKg = Math.max(0, ship.fuelKg - ship.throttle * FUEL_RATE_KGS * dt);

  gameStore.set({
    tS: snapshot.tS + dt,
    ship: {
      posKm: step.posKm,
      velKms,
      massKg: ship.massKg,
      fuelKg,
      throttle: ship.throttle,
    },
  });
}

export function warpTo(bodyId: string): void {
  const radiusKm = BODY_RADIUS_KM[bodyId] ?? DEFAULT_BODY_RADIUS_KM;
  gameStore.set({ targetId: bodyId, mode: "warp" });
  logEvent("warp", bodyId, `Warp jump to ${bodyId}`);
  const ship = gameStore.get().ship;
  gameStore.set({
    mode: "orbit",
    warp: 1,
    ship: {
      ...ship,
      posKm: [radiusKm + WARP_STANDOFF_KM, 0, 0],
      velKms: [0, 3, 0],
    },
  });
  addDiscovery(bodyId);
}
