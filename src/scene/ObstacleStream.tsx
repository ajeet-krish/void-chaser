"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getStream, activeObstacles, STREAM_TUNING } from "../game/stream";
import { mainRunner } from "../game/runner";
import { getStageState, stageProgress, stageAccent } from "../game/stages";
import {
  modelGeometry,
  whenModelReady,
  preloadModels,
  type ModelKind,
} from "../lib/model-geometries";

const CAPACITY = STREAM_TUNING.POOL_CAPACITY;
const GOLDEN_RATIO = 0.6180339887;
const TINT_FLOOR = 0.75;
const TINT_SPAN = 0.25;
const KINDS = [
  "asteroid",
  "satellite",
  "debris",
  "coin",
  "shield",
  "slowmo",
  "repair",
] as const;
const KIND_COUNT = KINDS.length;
const HOSTILE_COUNT = 3;
// Outline meshes are pushed after all KIND_COUNT base meshes.
const OUTLINE_BASE = KIND_COUNT;
const MESH_COUNT = KIND_COUNT + HOSTILE_COUNT;
const KIND_COUNTS = new Array<number>(KIND_COUNT).fill(0);
const OUTLINE_SCALE = 1.07;
const COIN_SPIN_RATE = 1.5;
const SHIELD_SPIN_RATE = 2.0;
const SHIELD_ROLL_RATE = 1.0;

const dummy = new THREE.Object3D();
const dummyOutline = new THREE.Object3D();
const tint = new THREE.Color();

// Original declared hostile colors; material.color mutates, so the pristine
// bases live here and every frame blends a copy toward the stage accent.
const BASE_ASTEROID = "#9AA1AC";
const BASE_SATELLITE = "#C2C8D2";
const BASE_DEBRIS = "#8F7A66";
const STAGE_TINT_MIX = 0.35;

const baseAsteroid = new THREE.Color(BASE_ASTEROID);
const baseSatellite = new THREE.Color(BASE_SATELLITE);
const baseDebris = new THREE.Color(BASE_DEBRIS);
const accentFrom = new THREE.Color();
const accentTo = new THREE.Color();
const stageAccentColor = new THREE.Color();
const kindTarget = new THREE.Color();

// Advances only while the run is flying, so per-instance tumble freezes with
// the stream distance when the flight ends.
let tumbleTime = 0;

function tintHostile(
  material: THREE.MeshStandardMaterial,
  base: THREE.Color,
  blend: number
): void {
  kindTarget.copy(base).lerp(stageAccentColor, STAGE_TINT_MIX);
  material.color.lerp(kindTarget, blend);
}

function fillInstanceColors(mesh: THREE.InstancedMesh): void {
  for (let i = 0; i < CAPACITY; i++) {
    // Instance color multiplies the material color, so a scalar tint scales the base.
    const f = TINT_FLOOR + TINT_SPAN * ((i * GOLDEN_RATIO) % 1);
    tint.setRGB(f, f, f);
    mesh.setColorAt(i, tint);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export default function ObstacleStream() {
  const asteroidRef = useRef<THREE.InstancedMesh>(null);
  const satelliteRef = useRef<THREE.InstancedMesh>(null);
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const coinRef = useRef<THREE.InstancedMesh>(null);
  const shieldRef = useRef<THREE.InstancedMesh>(null);
  const slowmoRef = useRef<THREE.InstancedMesh>(null);
  const repairRef = useRef<THREE.InstancedMesh>(null);
  const outlineAsteroidRef = useRef<THREE.InstancedMesh>(null);
  const outlineSatelliteRef = useRef<THREE.InstancedMesh>(null);
  const outlineDebrisRef = useRef<THREE.InstancedMesh>(null);
  const meshesRef = useRef<THREE.InstancedMesh[]>([]);
  const colorsFilledRef = useRef(false);
  const pendingModelKindsRef = useRef<Set<ModelKind>>(new Set());
  const swappedModelKindsRef = useRef<Set<ModelKind>>(new Set());

  const geometries = useMemo(
    () => ({
      asteroid: new THREE.IcosahedronGeometry(1, 1),
      satellite: new THREE.BoxGeometry(1.6, 0.7, 0.7),
      debris: new THREE.TetrahedronGeometry(1, 0),
      coin: new THREE.OctahedronGeometry(0.8, 0),
      shield: new THREE.TorusGeometry(0.62, 0.17, 12, 32),
      slowmo: new THREE.DodecahedronGeometry(0.85, 0),
      repair: new THREE.SphereGeometry(0.8, 16, 12),
    }),
    []
  );

  const materials = useMemo(
    () => ({
      asteroid: new THREE.MeshStandardMaterial({
        color: "#9AA1AC",
        flatShading: true,
        roughness: 0.95,
        metalness: 0.05,
      }),
      satellite: new THREE.MeshStandardMaterial({
        color: "#C2C8D2",
        roughness: 0.4,
        metalness: 0.7,
      }),
      debris: new THREE.MeshStandardMaterial({
        color: "#8F7A66",
        roughness: 0.8,
        metalness: 0.2,
      }),
      coin: new THREE.MeshStandardMaterial({
        color: "#4DA6FF",
        emissive: "#1E6EB8",
        emissiveIntensity: 0.7,
        metalness: 0.5,
        roughness: 0.3,
      }),
      shield: new THREE.MeshStandardMaterial({
        color: "#EAF6FF",
        emissive: "#6FD9FF",
        emissiveIntensity: 0.8,
        metalness: 0.4,
        roughness: 0.25,
      }),
      slowmo: new THREE.MeshStandardMaterial({
        color: "#B06AFF",
        emissive: "#6A2FCF",
        emissiveIntensity: 0.7,
        metalness: 0.3,
        roughness: 0.35,
      }),
      repair: new THREE.MeshStandardMaterial({
        color: "#6BFF8F",
        emissive: "#17B84F",
        emissiveIntensity: 0.7,
        metalness: 0.1,
        roughness: 0.4,
      }),
      outline: new THREE.MeshBasicMaterial({
        color: "#DCE8FF",
        side: THREE.BackSide,
        depthWrite: false,
        transparent: false,
      }),
    }),
    []
  );

  useEffect(() => {
    const asteroid = asteroidRef.current;
    const satellite = satelliteRef.current;
    const debris = debrisRef.current;
    const coin = coinRef.current;
    const shield = shieldRef.current;
    const slowmo = slowmoRef.current;
    const repair = repairRef.current;
    const outlineAsteroid = outlineAsteroidRef.current;
    const outlineSatellite = outlineSatelliteRef.current;
    const outlineDebris = outlineDebrisRef.current;
    if (
      !asteroid ||
      !satellite ||
      !debris ||
      !coin ||
      !shield ||
      !slowmo ||
      !repair ||
      !outlineAsteroid ||
      !outlineSatellite ||
      !outlineDebris
    )
      return;
    const meshes = meshesRef.current;
    meshes.length = 0;
    meshes.push(
      asteroid,
      satellite,
      debris,
      coin,
      shield,
      slowmo,
      repair,
      outlineAsteroid,
      outlineSatellite,
      outlineDebris
    );
    if (colorsFilledRef.current) return;
    // Hostile meshes take the golden-ratio tint; emissive pickups and flat
    // outline hulls stay uniform so every pickup glows the same at speed.
    fillInstanceColors(asteroid);
    fillInstanceColors(satellite);
    fillInstanceColors(debris);
    colorsFilledRef.current = true;
  }, []);

  useEffect(() => {
    preloadModels();
    const unsubscribe = whenModelReady((kind) => {
      pendingModelKindsRef.current.add(kind);
    });
    return unsubscribe;
  }, []);

  useFrame((_state, dt) => {
    const meshes = meshesRef.current;
    if (meshes.length !== MESH_COUNT) return;

    const runner = mainRunner();
    if (runner.state === "flying" && Number.isFinite(dt) && dt > 0)
      tumbleTime += dt;

    // Model swaps queue from the ready callback and apply here, after the
    // mesh refs have attached; a kind stays pending until its geometry lands.
    const pendingModels = pendingModelKindsRef.current;
    if (pendingModels.size > 0) {
      const swappedKinds = swappedModelKindsRef.current;
      for (const kind of pendingModels) {
        const kindIndex = KINDS.indexOf(kind);
        if (kindIndex < 0) {
          pendingModels.delete(kind);
          continue;
        }
        if (swappedKinds.has(kind)) {
          pendingModels.delete(kind);
          continue;
        }
        const g = modelGeometry(kind);
        if (!g) continue;
        meshes[kindIndex].geometry = g;
        if (kindIndex < HOSTILE_COUNT) {
          meshes[OUTLINE_BASE + kindIndex].geometry = g;
        }
        swappedKinds.add(kind);
        pendingModels.delete(kind);
      }
    }

    const stageState = getStageState();
    if (stageState.prevIndex === stageState.index) {
      stageAccentColor.set(stageAccent(stageState.index).obstacle);
    } else {
      accentFrom.set(stageAccent(stageState.prevIndex).obstacle);
      accentTo.set(stageAccent(stageState.index).obstacle);
      stageAccentColor.copy(accentFrom).lerp(accentTo, stageProgress());
    }
    if (Number.isFinite(dt) && dt > 0) {
      const blend = 1 - Math.exp(-6 * dt);
      tintHostile(materials.asteroid, baseAsteroid, blend);
      tintHostile(materials.satellite, baseSatellite, blend);
      tintHostile(materials.debris, baseDebris, blend);
    }

    const s = getStream();
    const list = activeObstacles(s);
    for (let k = 0; k < KIND_COUNT; k++) KIND_COUNTS[k] = 0;

    for (let i = 0; i < s.activeCount; i++) {
      const o = list[i];
      if (!o) continue;
      if (
        !Number.isFinite(o.x) ||
        !Number.isFinite(o.y) ||
        !Number.isFinite(o.z) ||
        !Number.isFinite(o.yaw) ||
        !Number.isFinite(o.spin) ||
        !Number.isFinite(o.radius)
      )
        continue;
      const k = KINDS.indexOf(o.kind);
      if (k < 0) continue;
      const slot = KIND_COUNTS[k];
      if (slot >= CAPACITY) continue;

      dummy.position.set(o.x, o.y, o.z);
      if (o.kind === "coin") {
        dummy.rotation.set(
          tumbleTime * COIN_SPIN_RATE + o.yaw,
          o.yaw,
          0
        );
      } else if (o.kind === "shield") {
        dummy.rotation.set(
          tumbleTime * SHIELD_SPIN_RATE,
          o.yaw,
          tumbleTime * SHIELD_ROLL_RATE
        );
      } else if (o.kind === "slowmo") {
        dummy.rotation.set(tumbleTime * 1.0, o.yaw + tumbleTime * 0.8, 0);
      } else if (o.kind === "repair") {
        dummy.rotation.set(0, o.yaw + tumbleTime * 1.2, 0);
      } else {
        dummy.rotation.set(o.yaw * 0.3, o.yaw + o.spin * tumbleTime, o.yaw * 0.7);
      }
      dummy.scale.setScalar(o.radius);
      dummy.updateMatrix();

      meshes[k].setMatrixAt(slot, dummy.matrix);
      if (k < HOSTILE_COUNT) {
        dummyOutline.position.copy(dummy.position);
        dummyOutline.rotation.copy(dummy.rotation);
        dummyOutline.scale.setScalar(o.radius * OUTLINE_SCALE);
        dummyOutline.updateMatrix();
        meshes[OUTLINE_BASE + k].setMatrixAt(slot, dummyOutline.matrix);
      }
      KIND_COUNTS[k] = slot + 1;
    }

    // Counts and matrices refresh unconditionally: ten dirty flags per frame
    // is cheaper than bookkeeping, and this loop is a handful of stores.
    for (let k = 0; k < KIND_COUNT; k++) {
      const count = KIND_COUNTS[k];
      const mesh = meshes[k];
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (k < HOSTILE_COUNT) {
        const outline = meshes[OUTLINE_BASE + k];
        outline.count = count;
        outline.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="obstacle-stream">
      <instancedMesh
        ref={asteroidRef}
        args={[geometries.asteroid, materials.asteroid, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={satelliteRef}
        args={[geometries.satellite, materials.satellite, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={debrisRef}
        args={[geometries.debris, materials.debris, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={coinRef}
        args={[geometries.coin, materials.coin, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={shieldRef}
        args={[geometries.shield, materials.shield, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={slowmoRef}
        args={[geometries.slowmo, materials.slowmo, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={repairRef}
        args={[geometries.repair, materials.repair, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={outlineAsteroidRef}
        args={[geometries.asteroid, materials.outline, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={outlineSatelliteRef}
        args={[geometries.satellite, materials.outline, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={outlineDebrisRef}
        args={[geometries.debris, materials.outline, CAPACITY]}
        frustumCulled={false}
      />
    </group>
  );
}
