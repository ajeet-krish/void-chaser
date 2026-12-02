"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DRACOLoader, GLTFLoader, MeshoptDecoder, type GLTF } from "three-stdlib";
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
  modelIndex: number;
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
  modelMat: THREE.MeshStandardMaterial | null;
  ring: THREE.Mesh | null;
  ringMat: THREE.MeshBasicMaterial | null;
  appliedBody: number;
  appliedModel: number;
};

const PARADE_SEED = 20261201;
const PLANET_SPACING = 1200;
const PLANET_HORIZON = 1600;
const SPACING_JITTER = 600;
const MIN_RADIUS = 30;
const RADIUS_SPREAD = 60;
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

// Ultimate Space Kit planet GLBs; a missing or still-loading file leaves the
// photo sphere in place for that slot.
const PLANET_MODELS = [
  "planet-1",
  "planet-2",
  "planet-3",
  "planet-4",
  "planet-5",
  "planet-6",
  "planet-7",
  "planet-8",
  "planet-9",
  "planet-10",
  "planet-11",
];
const PLANET_MODEL_PATHS = PLANET_MODELS.map((name) => `/models/${name}.glb`);
const PLANET_DRACO_DECODER_PATH = "https://www.gstatic.com/draco/versioned/decoders/1.5.5/";
const PLANET_UNIT_RADIUS_TOLERANCE = 0.01;
const UNIT_SPHERE = new THREE.SphereGeometry(1, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS);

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
  return { active: false, bodyIndex: -1, modelIndex: -1, x: 0, y: 0, z: 0, r: 1, side: 1 };
}

function makeSlotRefs(): SlotRefs {
  return {
    group: null,
    sphere: null,
    sphereMat: null,
    modelMat: new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.6,
      metalness: 0.1,
    }),
    ring: null,
    ringMat: null,
    appliedBody: -1,
    appliedModel: -1,
  };
}

const SLOTS: ParadeSlot[] = [makeSlot(), makeSlot(), makeSlot(), makeSlot(), makeSlot()];
const MAX_ALIVE = SLOTS.length;

const TEXTURE_BY_BODY = new Map<string, THREE.Texture | null>();
const RING_TEXTURE_BY_BODY = new Map<string, THREE.Texture | null>();
const RING_GEOMETRY_BY_BODY = new Map<string, THREE.RingGeometry>();

let rng = mulberry32(PARADE_SEED);
let nextPathDistance = 0;
let bodyCursor = 0;
let spawnCursor = 0;
let modelCursor = 0;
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

const planetGeometryCache = new Map<number, THREE.BufferGeometry>();
const planetLoadFailures = new Set<number>();
let planetLoader: GLTFLoader | null = null;
let planetLoadsStarted = false;

function getPlanetLoader(): GLTFLoader {
  if (planetLoader === null) {
    planetLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(PLANET_DRACO_DECODER_PATH);
    planetLoader.setDRACOLoader(dracoLoader);
    planetLoader.setMeshoptDecoder(MeshoptDecoder());
  }
  return planetLoader;
}

function normalizePlanetGeometry(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box) {
    const center = box.getCenter(new THREE.Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
  }
  geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere ? geometry.boundingSphere.radius : 0;
  if (radius > 0 && Math.abs(radius - 1) > PLANET_UNIT_RADIUS_TOLERANCE) {
    const factor = 1 / radius;
    geometry.scale(factor, factor, factor);
  }
  if (!geometry.getAttribute("normal")) {
    geometry.computeVertexNormals();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function extractPlanetGeometry(gltf: GLTF, path: string): THREE.BufferGeometry | null {
  gltf.scene.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });

  const firstMesh = meshes[0];
  if (!firstMesh) {
    console.warn(`[planet-parade] no mesh found in planet model at ${path}`);
    return null;
  }
  if (meshes.length > 1) {
    console.warn(`[planet-parade] planet model at ${path} has ${meshes.length} meshes; keeping only the first`);
  }

  const geometry = firstMesh.geometry.clone();
  geometry.applyMatrix4(firstMesh.matrixWorld);
  normalizePlanetGeometry(geometry);
  for (const mesh of meshes) {
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      material.dispose();
    }
  }
  return geometry;
}

function loadPlanetModel(index: number): void {
  if (planetLoadFailures.has(index)) return;
  const path = PLANET_MODEL_PATHS[index];
  getPlanetLoader()
    .loadAsync(path)
    .then((gltf) => {
      const geometry = extractPlanetGeometry(gltf, path);
      if (geometry === null) {
        planetLoadFailures.add(index);
        return;
      }
      planetGeometryCache.set(index, geometry);
    })
    .catch((error: unknown) => {
      if (planetLoadFailures.has(index)) return;
      planetLoadFailures.add(index);
      console.warn(`[planet-parade] could not load planet model from ${path}; photo spheres stay in place`, error);
    });
}

function ensurePlanetModelLoads(): void {
  if (planetLoadsStarted) return;
  planetLoadsStarted = true;
  for (let i = 0; i < PLANET_MODEL_PATHS.length; i += 1) {
    loadPlanetModel(i);
  }
}

function planetModelGeometry(index: number): THREE.BufferGeometry | null {
  if (index < 0 || index >= PLANET_MODEL_PATHS.length) return null;
  return planetGeometryCache.get(index) ?? null;
}

function resetParade(distance: number): void {
  rng = mulberry32(PARADE_SEED);
  nextPathDistance = distance + PLANET_SPACING;
  bodyCursor = 0;
  spawnCursor = 0;
  modelCursor = 0;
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

  // Even spawn index keeps the photo sphere; odd spawn index uses an Ultimate
  // Space Kit model once its GLB is cached, else the sphere fallback.
  const wantsModel = spawnCursor % 2 === 1;
  spawnCursor += 1;
  const modelIndex = wantsModel ? modelCursor % PLANET_MODEL_PATHS.length : -1;
  if (wantsModel) modelCursor += 1;

  const slot = SLOTS[free];
  const r = MIN_RADIUS + rng() * RADIUS_SPREAD;
  sideFlip = -sideFlip;

  slot.active = true;
  slot.bodyIndex = bodyIndex;
  slot.modelIndex = modelIndex;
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

function applyBody(refs: SlotRefs, body: ParadeBody, modelIndex: number): void {
  const sphere = refs.sphere;
  const sphereMat = refs.sphereMat;
  if (sphere) sphere.rotation.y = 0;

  const modelGeometry = modelIndex >= 0 ? planetModelGeometry(modelIndex) : null;
  const usingModel = modelGeometry !== null;

  if (sphere && modelGeometry) {
    sphere.geometry = modelGeometry;
    const modelMat = refs.modelMat;
    if (modelMat) {
      modelMat.color.set(body.color);
      sphere.material = modelMat;
    }
  } else if (sphere) {
    sphere.geometry = UNIT_SPHERE;
    if (sphereMat) sphere.material = sphereMat;
  }

  if (!usingModel && sphereMat) {
    sphereMat.map = paradeTexture(body);
    sphereMat.needsUpdate = true;
  }

  if (modelIndex >= 0) {
    const ring = refs.ring;
    if (ring) ring.visible = false;
  } else {
    applyRing(refs, body);
  }
}

export default function PlanetParade() {
  const slots = useRef<SlotRefs[]>([
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
  ]).current;

  const lastRunT = useRef(0);
  const lastDistance = useRef(0);
  const started = useRef(false);

  useFrame((_state, delta) => {
    ensurePlanetModelLoads();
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
      if (
        ready &&
        (refs.appliedBody !== slot.bodyIndex || refs.appliedModel !== slot.modelIndex)
      ) {
        applyBody(refs, body, slot.modelIndex);
        refs.appliedBody = slot.bodyIndex;
        refs.appliedModel = slot.modelIndex;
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
            <primitive object={UNIT_SPHERE} attach="geometry" dispose={null} />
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
