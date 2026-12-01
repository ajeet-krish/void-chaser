"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mainRunner } from "../game/runner";
import { BODIES } from "../game/system";
import { textureManager } from "../lib/texture-manager";
import { makeEarthTexture, makeMoonTexture, makeGlowTexture } from "../lib/textures";

// Planet Parade: decorative flyby only. Picks and placements come from a per-run seeded
// shuffle, not a real ephemeris, so nothing here is collidable, clickable, or accurate
// astronomy.

type ParadeBody = (typeof BODIES)[number];

type ParadeSlot = {
  active: boolean;
  bodyIndex: number;
  x: number;
  y: number;
  z: number;
  r: number;
  side: number;
};

type SlotRefs = {
  group: THREE.Group | null;
  sphere: THREE.Mesh | null;
  sphereMat: THREE.MeshStandardMaterial | null;
  ring: THREE.Mesh | null;
  ringMat: THREE.MeshBasicMaterial | null;
  appliedBody: number;
};

const PARADE_SEED = 20261201;
const PLANET_SPACING = 1800;
const PLANET_HORIZON = 1400;
const SPACING_JITTER = 600;
const MIN_RADIUS = 18;
const RADIUS_SPREAD = 37;
const CORRIDOR_CLEAR = 18;
const X_OFFSET_SPREAD = 30;
const Y_SPREAD = 50;
const DESPAWN_MARGIN = 100;
const MAX_FRAME_DT = 0.1;
const SPHERE_WIDTH_SEGMENTS = 48;
const SPHERE_HEIGHT_SEGMENTS = 32;
const RING_SEGMENTS = 96;
const RING_TILT_X = -Math.PI / 2;
const GLOW_FALLBACK_EDGE = "#0b1024";

const PARADE_BODIES = BODIES.filter((body) => body.kind !== "star");

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSlot(): ParadeSlot {
  return { active: false, bodyIndex: -1, x: 0, y: 0, z: 0, r: 1, side: 1 };
}

function makeSlotRefs(): SlotRefs {
  return {
    group: null,
    sphere: null,
    sphereMat: null,
    ring: null,
    ringMat: null,
    appliedBody: -1,
  };
}

const SLOTS: ParadeSlot[] = [makeSlot(), makeSlot(), makeSlot()];
const MAX_ALIVE = SLOTS.length;

const TEXTURE_BY_BODY = new Map<string, THREE.Texture | null>();
const RING_TEXTURE_BY_BODY = new Map<string, THREE.Texture | null>();
const RING_GEOMETRY_BY_BODY = new Map<string, THREE.RingGeometry>();

let rng = mulberry32(PARADE_SEED);
let nextPathDistance = 0;
let bodyCursor = 0;
let sideFlip = 1;

function paradeTexture(body: ParadeBody): THREE.Texture | null {
  const cached = TEXTURE_BY_BODY.get(body.id);
  if (cached !== undefined) return cached;
  const resolved =
    textureManager.get(body.textureKey, () => {
      if (body.id === "earth") return makeEarthTexture();
      if (body.id === "moon") return makeMoonTexture();
      return makeGlowTexture(body.color, body.color, GLOW_FALLBACK_EDGE);
    }) ?? null;
  TEXTURE_BY_BODY.set(body.id, resolved);
  return resolved;
}

function ringTexture(body: ParadeBody): THREE.Texture | null {
  const cached = RING_TEXTURE_BY_BODY.get(body.id);
  if (cached !== undefined) return cached;
  const ringDef = body.ring;
  const resolved = ringDef ? textureManager.get(ringDef.textureKey, () => null) ?? null : null;
  RING_TEXTURE_BY_BODY.set(body.id, resolved);
  return resolved;
}

function resetParade(distance: number): void {
  rng = mulberry32(PARADE_SEED);
  nextPathDistance = distance + PLANET_SPACING;
  bodyCursor = 0;
  sideFlip = 1;
  for (let i = 0; i < MAX_ALIVE; i += 1) {
    SLOTS[i].active = false;
  }
}

function activeCount(): number {
  let count = 0;
  for (let i = 0; i < MAX_ALIVE; i += 1) {
    if (SLOTS[i].active) count += 1;
  }
  return count;
}

function spawnPlanet(distance: number): void {
  if (PARADE_BODIES.length === 0) return;
  let free = -1;
  for (let i = 0; i < MAX_ALIVE; i += 1) {
    if (!SLOTS[i].active) {
      free = i;
      break;
    }
  }
  if (free < 0) return;

  const bodyIndex = bodyCursor % PARADE_BODIES.length;
  bodyCursor += 1;

  const slot = SLOTS[free];
  const r = MIN_RADIUS + rng() * RADIUS_SPREAD;
  sideFlip = -sideFlip;

  slot.active = true;
  slot.bodyIndex = bodyIndex;
  slot.r = r;
  slot.side = sideFlip;
  slot.x = slot.side * (r + CORRIDOR_CLEAR + rng() * X_OFFSET_SPREAD);
  slot.y = (rng() - 0.5) * Y_SPREAD;
  slot.z = distance - nextPathDistance;
  nextPathDistance += PLANET_SPACING + (rng() - 0.5) * SPACING_JITTER;
}

function applyRing(refs: SlotRefs, body: ParadeBody): void {
  const ring = refs.ring;
  const ringMat = refs.ringMat;
  if (!ring || !ringMat) return;

  const ringDef = body.ring;
  if (!ringDef || !(body.radiusKm > 0)) {
    ring.visible = false;
    return;
  }

  let geometry = RING_GEOMETRY_BY_BODY.get(body.id);
  if (!geometry) {
    geometry = new THREE.RingGeometry(
      ringDef.innerKm / body.radiusKm,
      ringDef.outerKm / body.radiusKm,
      RING_SEGMENTS
    );
    geometry.userData.paradeCached = true;
    RING_GEOMETRY_BY_BODY.set(body.id, geometry);
  }
  if (ring.geometry !== geometry) {
    const previous = ring.geometry;
    if (!previous.userData.paradeCached) previous.dispose();
    ring.geometry = geometry;
  }

  ringMat.map = ringTexture(body);
  ringMat.needsUpdate = true;
  ring.visible = true;
}

function applyBody(refs: SlotRefs, body: ParadeBody): void {
  const sphere = refs.sphere;
  if (sphere) sphere.rotation.y = 0;

  const sphereMat = refs.sphereMat;
  if (sphereMat) {
    sphereMat.map = paradeTexture(body);
    sphereMat.needsUpdate = true;
  }

  applyRing(refs, body);
}

export default function PlanetParade() {
  const slots = useRef<SlotRefs[]>([makeSlotRefs(), makeSlotRefs(), makeSlotRefs()]).current;

  const lastRunT = useRef(0);
  const lastDistance = useRef(0);
  const started = useRef(false);

  useFrame((_state, delta) => {
    const runner = mainRunner();

    const restarting = !started.current || runner.runT < lastRunT.current;
    started.current = true;
    if (restarting) {
      resetParade(runner.distance);
      lastDistance.current = runner.distance;
    }
    lastRunT.current = runner.runT;

    const step = runner.distance - lastDistance.current;
    lastDistance.current = runner.distance;
    const dt = Number.isFinite(delta) ? Math.min(Math.max(delta, 0), MAX_FRAME_DT) : 0;

    for (let i = 0; i < MAX_ALIVE; i += 1) {
      const slot = SLOTS[i];
      if (!slot.active) continue;
      slot.z += step;
      if (slot.z > slot.r + DESPAWN_MARGIN) slot.active = false;
    }

    let guard = 0;
    while (
      guard < MAX_ALIVE &&
      PARADE_BODIES.length > 0 &&
      activeCount() < MAX_ALIVE &&
      nextPathDistance - runner.distance <= PLANET_HORIZON
    ) {
      spawnPlanet(runner.distance);
      guard += 1;
    }

    for (let i = 0; i < MAX_ALIVE; i += 1) {
      const slot = SLOTS[i];
      const refs = slots[i];
      const group = refs.group;
      if (!group) continue;

      const body = slot.active ? PARADE_BODIES[slot.bodyIndex] : undefined;
      group.visible = body !== undefined;
      if (!body) continue;

      group.position.set(slot.x, slot.y, slot.z);
      group.scale.setScalar(slot.r);

      const ready =
        refs.sphere !== null &&
        refs.sphereMat !== null &&
        refs.ring !== null &&
        refs.ringMat !== null;
      if (ready && refs.appliedBody !== slot.bodyIndex) {
        applyBody(refs, body);
        refs.appliedBody = slot.bodyIndex;
      }

      const sphere = refs.sphere;
      const period = body.rotationPeriodS;
      if (sphere && Number.isFinite(period) && period !== 0) {
        sphere.rotation.y += ((2 * Math.PI) / period) * dt;
      }
    }
  });

  return (
    <>
      {slots.map((rec, index) => (
        <group key={`parade-slot-${index}`} visible={false} ref={(el) => { rec.group = el; }}>
          <mesh raycast={() => null} ref={(el) => { rec.sphere = el; }}>
            <sphereGeometry args={[1, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS]} />
            <meshStandardMaterial
              ref={(el) => { rec.sphereMat = el; }}
              roughness={0.9}
              metalness={0}
            />
          </mesh>
          <mesh
            visible={false}
            rotation={[RING_TILT_X, 0, 0]}
            raycast={() => null}
            ref={(el) => { rec.ring = el; }}
          >
            <ringGeometry args={[1, 2, RING_SEGMENTS]} />
            <meshBasicMaterial
              ref={(el) => { rec.ringMat = el; }}
              side={THREE.DoubleSide}
              transparent
            />
          </mesh>
        </group>
      ))}
    </>
  );
}
