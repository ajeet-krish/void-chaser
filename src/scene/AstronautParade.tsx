"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DRACOLoader, GLTFLoader, MeshoptDecoder, type GLTF } from "three-stdlib";
import { mainRunner } from "../game/runner";

// Astronaut Parade: decorative background drifters that mirror the planet
// parade's contract. Four fixed slots, per-run seeded placements, no raycast,
// no collision, no per-frame allocation. Astronauts never enter the corridor
// and are never interactable; they read as suits tumbling outside the glass.

type AstronautSlot = {
  active: boolean;
  modelIndex: number;
  x: number;
  y: number;
  z: number;
  r: number;
  side: number;
  pitch: number;
  yaw: number;
  roll: number;
  spinX: number;
  spinY: number;
  spinZ: number;
};

type SlotRefs = {
  group: THREE.Group | null;
  mesh: THREE.Mesh | null;
  fallbackMat: THREE.MeshStandardMaterial | null;
  // -2 means nothing applied yet, -1 means the shared fallback capsule,
  // 0+ means that cached GLB model is on the mesh.
  appliedModel: number;
};

type AstronautModel = {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
};

const ASTRONAUT_SEED = 20261202;
const ASTRONAUT_SPACING = 1400;
const ASTRONAUT_HORIZON = 1600;
const SPACING_JITTER = 600;
const MIN_RADIUS = 8;
const RADIUS_SPREAD = 8;
// Clearance proof: slot.x = side * (r + CORRIDOR_CLEAR + rng() * X_OFFSET_SPREAD),
// so the inner edge of the bounding sphere sits at |x| - r >= CORRIDOR_CLEAR,
// and RUNNER_TUNING.CORRIDOR_HALF_W is 6. The gap from corridor wall to suit
// surface is at least 22 - 6 = 16 units at the closest, plus 0..30 of side
// jitter. Tumble cannot shrink that: normalized geometry is parked with its
// bounding sphere on the origin, so the mesh never exceeds its own r, in x or
// any axis. Astronauts tumble, hence 22 instead of the planet parade's 18.
const CORRIDOR_CLEAR = 22;
const X_OFFSET_SPREAD = 30;
const Y_SPREAD = 80;
const DESPAWN_MARGIN = 100;
const MAX_FRAME_DT = 0.1;
const TUMBLE_SPIN_SPREAD = 0.6;
const FALLBACK_RADIUS = 0.5;
const FALLBACK_LENGTH = 1;
const FALLBACK_CAP_SEGMENTS = 6;
const FALLBACK_RADIAL_SEGMENTS = 12;
const FALLBACK_COLOR = "#9AA1AC";

// Four drifting suits; a missing or still-loading file leaves the shared
// grey capsule stand-in in place for that slot, forever, with one warning
// per file.
const ASTRONAUT_MODELS = [
  "astronaut-frog",
  "astronaut-redpanda",
  "astronaut-flamingo",
  "astronaut-bee",
];
const ASTRONAUT_MODEL_PATHS = ASTRONAUT_MODELS.map((name) => `/models/${name}.glb`);
const ASTRONAUT_MODEL_COUNT = ASTRONAUT_MODEL_PATHS.length;
const ASTRONAUT_DRACO_DECODER_PATH = "https://www.gstatic.com/draco/versioned/decoders/1.5.5/";
const ASTRONAUT_UNIT_RADIUS_TOLERANCE = 0.01;
// Bounding radius is exactly 1 (cap centers at +/-0.5, cap radius 0.5), so
// slot scale r is the true world radius used by the clearance proof.
const FALLBACK_CAPSULE = new THREE.CapsuleGeometry(
  FALLBACK_RADIUS,
  FALLBACK_LENGTH,
  FALLBACK_CAP_SEGMENTS,
  FALLBACK_RADIAL_SEGMENTS
);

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

function makeSlot(): AstronautSlot {
  return {
    active: false,
    modelIndex: -1,
    x: 0,
    y: 0,
    z: 0,
    r: 1,
    side: 1,
    pitch: 0,
    yaw: 0,
    roll: 0,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
  };
}

function makeSlotRefs(): SlotRefs {
  return { group: null, mesh: null, fallbackMat: null, appliedModel: -2 };
}

const SLOTS: AstronautSlot[] = [makeSlot(), makeSlot(), makeSlot(), makeSlot()];
const MAX_ALIVE = SLOTS.length;

// Composed transforms are written here and copied out, so a frame allocates
// nothing; the same pattern as the obstacle stream's instanced dummy.
const dummy = new THREE.Object3D();

// Advances only while the run is flying, so the drift freezes with the rest
// of the scene when the flight ends.
let tumbleTime = 0;

let rng = mulberry32(ASTRONAUT_SEED);
let nextPathDistance = 0;
let spawnCursor = 0;
let sideFlip = 1;

const astronautModelCache = new Map<number, AstronautModel>();
const astronautLoadFailures = new Set<number>();
let astronautLoader: GLTFLoader | null = null;
let astronautLoadsStarted = false;

function getAstronautLoader(): GLTFLoader {
  if (astronautLoader === null) {
    astronautLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(ASTRONAUT_DRACO_DECODER_PATH);
    astronautLoader.setDRACOLoader(dracoLoader);
    astronautLoader.setMeshoptDecoder(MeshoptDecoder());
  }
  return astronautLoader;
}

function normalizeAstronautGeometry(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box) {
    const center = box.getCenter(new THREE.Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
  }
  geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere ? geometry.boundingSphere.radius : 0;
  if (radius > 0 && Math.abs(radius - 1) > ASTRONAUT_UNIT_RADIUS_TOLERANCE) {
    const factor = 1 / radius;
    geometry.scale(factor, factor, factor);
  }
  // Park the bounding sphere on the origin so every vertex stays within
  // roughly one unit of the slot position. The corridor clearance proof
  // assumes the mesh never exceeds its own radius in any axis.
  geometry.computeBoundingSphere();
  const parked = geometry.boundingSphere;
  if (parked) geometry.translate(-parked.center.x, -parked.center.y, -parked.center.z);
  if (!geometry.getAttribute("normal")) {
    geometry.computeVertexNormals();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function extractAstronautModel(gltf: GLTF, path: string): AstronautModel | null {
  gltf.scene.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });

  const firstMesh = meshes[0];
  if (!firstMesh) {
    console.warn(`[astronaut-parade] no mesh found in astronaut model at ${path}`);
    return null;
  }
  if (meshes.length > 1) {
    console.warn(
      `[astronaut-parade] astronaut model at ${path} has ${meshes.length} meshes; keeping only the first`
    );
  }

  const geometry = firstMesh.geometry.clone();
  geometry.applyMatrix4(firstMesh.matrixWorld);
  normalizeAstronautGeometry(geometry);

  // Materials are cloned before the source scene is torn down, so the suit
  // keeps its GLB look untouched: no per-slot tint, no color override.
  const sourceMaterial = firstMesh.material;
  const material: THREE.Material | THREE.Material[] = Array.isArray(sourceMaterial)
    ? sourceMaterial.map((entry) => entry.clone())
    : sourceMaterial.clone();

  for (const mesh of meshes) {
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const entry of materials) {
      entry.dispose();
    }
  }
  return { geometry, material };
}

function loadAstronautModel(index: number): void {
  if (astronautLoadFailures.has(index)) return;
  const path = ASTRONAUT_MODEL_PATHS[index];
  getAstronautLoader()
    .loadAsync(path)
    .then((gltf) => {
      const model = extractAstronautModel(gltf, path);
      if (model === null) {
        astronautLoadFailures.add(index);
        return;
      }
      astronautModelCache.set(index, model);
    })
    .catch((error: unknown) => {
      if (astronautLoadFailures.has(index)) return;
      astronautLoadFailures.add(index);
      console.warn(
        `[astronaut-parade] could not load astronaut model from ${path}; capsule stand-ins stay in place`,
        error
      );
    });
}

function ensureAstronautModelLoads(): void {
  if (astronautLoadsStarted) return;
  astronautLoadsStarted = true;
  for (let i = 0; i < ASTRONAUT_MODEL_PATHS.length; i += 1) {
    loadAstronautModel(i);
  }
}

function astronautModel(index: number): AstronautModel | null {
  if (index < 0 || index >= ASTRONAUT_MODEL_PATHS.length) return null;
  return astronautModelCache.get(index) ?? null;
}

function resetAstronauts(distance: number): void {
  rng = mulberry32(ASTRONAUT_SEED);
  nextPathDistance = distance + ASTRONAUT_SPACING;
  spawnCursor = 0;
  sideFlip = 1;
  tumbleTime = 0;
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

function spawnAstronaut(distance: number): void {
  let free = -1;
  for (let i = 0; i < MAX_ALIVE; i += 1) {
    if (!SLOTS[i].active) {
      free = i;
      break;
    }
  }
  if (free < 0) return;

  const slot = SLOTS[free];
  const r = MIN_RADIUS + rng() * RADIUS_SPREAD;
  sideFlip = -sideFlip;

  // Round-robin across the four suits: spawn index % 4.
  slot.active = true;
  slot.modelIndex = spawnCursor % ASTRONAUT_MODEL_COUNT;
  spawnCursor += 1;
  slot.r = r;
  slot.side = sideFlip;
  slot.x = slot.side * (r + CORRIDOR_CLEAR + rng() * X_OFFSET_SPREAD);
  slot.y = (rng() - 0.5) * Y_SPREAD;
  slot.z = distance - nextPathDistance;
  slot.pitch = (rng() - 0.5) * Math.PI;
  slot.yaw = (rng() - 0.5) * Math.PI;
  slot.roll = (rng() - 0.5) * Math.PI;
  slot.spinX = (rng() - 0.5) * TUMBLE_SPIN_SPREAD;
  slot.spinY = (rng() - 0.5) * TUMBLE_SPIN_SPREAD;
  slot.spinZ = (rng() - 0.5) * TUMBLE_SPIN_SPREAD;
  nextPathDistance += ASTRONAUT_SPACING + (rng() - 0.5) * SPACING_JITTER;
}

export default function AstronautParade() {
  const slots = useRef<SlotRefs[]>([
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
  ]).current;

  const lastRunT = useRef(0);
  const lastDistance = useRef(0);
  const started = useRef(false);

  useFrame((_state, delta) => {
    ensureAstronautModelLoads();
    const runner = mainRunner();

    const restarting = !started.current || runner.runT < lastRunT.current;
    started.current = true;
    if (restarting) {
      resetAstronauts(runner.distance);
      lastDistance.current = runner.distance;
    }
    lastRunT.current = runner.runT;

    const step = runner.distance - lastDistance.current;
    lastDistance.current = runner.distance;
    const dt = Number.isFinite(delta) ? Math.min(Math.max(delta, 0), MAX_FRAME_DT) : 0;

    if (runner.state === "flying" && dt > 0) tumbleTime += dt;

    for (let i = 0; i < MAX_ALIVE; i += 1) {
      const slot = SLOTS[i];
      if (!slot.active) continue;
      slot.z += step;
      if (slot.z > slot.r + DESPAWN_MARGIN) slot.active = false;
    }

    let guard = 0;
    while (
      guard < MAX_ALIVE &&
      activeCount() < MAX_ALIVE &&
      nextPathDistance - runner.distance <= ASTRONAUT_HORIZON
    ) {
      spawnAstronaut(runner.distance);
      guard += 1;
    }

    for (let i = 0; i < MAX_ALIVE; i += 1) {
      const slot = SLOTS[i];
      const refs = slots[i];
      const group = refs.group;
      if (!group) continue;

      group.visible = slot.active;
      if (!slot.active) continue;

      dummy.position.set(slot.x, slot.y, slot.z);
      dummy.rotation.set(
        slot.pitch + tumbleTime * slot.spinX,
        slot.yaw + tumbleTime * slot.spinY,
        slot.roll + tumbleTime * slot.spinZ
      );
      dummy.scale.setScalar(slot.r);
      group.position.copy(dummy.position);
      group.quaternion.copy(dummy.quaternion);
      group.scale.copy(dummy.scale);

      const mesh = refs.mesh;
      const fallbackMat = refs.fallbackMat;
      if (!mesh || !fallbackMat) continue;

      const model = slot.modelIndex >= 0 ? astronautModel(slot.modelIndex) : null;
      const effectiveModel = model !== null ? slot.modelIndex : -1;
      if (refs.appliedModel !== effectiveModel) {
        if (model !== null) {
          mesh.geometry = model.geometry;
          mesh.material = model.material;
        } else {
          mesh.geometry = FALLBACK_CAPSULE;
          mesh.material = fallbackMat;
        }
        refs.appliedModel = effectiveModel;
      }
    }
  });

  return (
    <>
      {slots.map((rec, index) => (
        <group key={`astronaut-slot-${index}`} visible={false} ref={(el) => { rec.group = el; }}>
          <mesh raycast={() => null} ref={(el) => { rec.mesh = el; }}>
            <primitive object={FALLBACK_CAPSULE} attach="geometry" dispose={null} />
            <meshStandardMaterial
              ref={(el) => { rec.fallbackMat = el; }}
              color={FALLBACK_COLOR}
              roughness={0.7}
              metalness={0.05}
            />
          </mesh>
        </group>
      ))}
    </>
  );
}
