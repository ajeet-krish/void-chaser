"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getStream, activeObstacles, STREAM_TUNING } from "../game/stream";

const CAPACITY = STREAM_TUNING.POOL_CAPACITY;
const GOLDEN_RATIO = 0.6180339887;
const TINT_FLOOR = 0.75;
const TINT_SPAN = 0.25;
const KINDS = [
  "asteroid",
  "satellite",
  "debris",
  "coin",
  "boost",
  "shield",
] as const;
const KIND_COUNT = KINDS.length;
const HOSTILE_COUNT = 3;
const MESH_COUNT = KIND_COUNT + HOSTILE_COUNT;
const KIND_COUNTS = new Array<number>(KIND_COUNT).fill(0);
const OUTLINE_SCALE = 1.07;
const COIN_SPIN_RATE = 1.5;
const BOOST_SPIN_RATE = 1.2;
const BOOST_YAW_RATE = 1.6;
const SHIELD_SPIN_RATE = 2.0;
const SHIELD_ROLL_RATE = 1.0;

const dummy = new THREE.Object3D();
const dummyOutline = new THREE.Object3D();
const tint = new THREE.Color();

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
  const boostRef = useRef<THREE.InstancedMesh>(null);
  const shieldRef = useRef<THREE.InstancedMesh>(null);
  const outlineAsteroidRef = useRef<THREE.InstancedMesh>(null);
  const outlineSatelliteRef = useRef<THREE.InstancedMesh>(null);
  const outlineDebrisRef = useRef<THREE.InstancedMesh>(null);
  const meshesRef = useRef<THREE.InstancedMesh[]>([]);
  const colorsFilledRef = useRef(false);

  const geometries = useMemo(
    () => ({
      asteroid: new THREE.IcosahedronGeometry(1, 1),
      satellite: new THREE.BoxGeometry(1.6, 0.7, 0.7),
      debris: new THREE.TetrahedronGeometry(1, 0),
      coin: new THREE.OctahedronGeometry(0.8, 0),
      boost: new THREE.BoxGeometry(1.0, 1.0, 1.0),
      shield: new THREE.TorusGeometry(0.62, 0.17, 12, 32),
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
      boost: new THREE.MeshStandardMaterial({
        color: "#4DFF88",
        emissive: "#17B85A",
        emissiveIntensity: 0.7,
        metalness: 0.2,
        roughness: 0.35,
      }),
      shield: new THREE.MeshStandardMaterial({
        color: "#EAF6FF",
        emissive: "#6FD9FF",
        emissiveIntensity: 0.8,
        metalness: 0.4,
        roughness: 0.25,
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
    const boost = boostRef.current;
    const shield = shieldRef.current;
    const outlineAsteroid = outlineAsteroidRef.current;
    const outlineSatellite = outlineSatelliteRef.current;
    const outlineDebris = outlineDebrisRef.current;
    if (
      !asteroid ||
      !satellite ||
      !debris ||
      !coin ||
      !boost ||
      !shield ||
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
      boost,
      shield,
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

  useFrame((state) => {
    const meshes = meshesRef.current;
    if (meshes.length !== MESH_COUNT) return;

    const s = getStream();
    const list = activeObstacles(s);
    const elapsed = state.clock.elapsedTime;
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
          elapsed * COIN_SPIN_RATE + o.yaw,
          o.yaw,
          0
        );
      } else if (o.kind === "boost") {
        dummy.rotation.set(
          elapsed * BOOST_SPIN_RATE,
          o.yaw + elapsed * BOOST_YAW_RATE,
          0
        );
      } else if (o.kind === "shield") {
        dummy.rotation.set(
          elapsed * SHIELD_SPIN_RATE,
          o.yaw,
          elapsed * SHIELD_ROLL_RATE
        );
      } else {
        dummy.rotation.set(o.yaw * 0.3, o.yaw + o.spin * elapsed, o.yaw * 0.7);
      }
      dummy.scale.setScalar(o.radius);
      dummy.updateMatrix();

      meshes[k].setMatrixAt(slot, dummy.matrix);
      if (k < HOSTILE_COUNT) {
        dummyOutline.position.copy(dummy.position);
        dummyOutline.rotation.copy(dummy.rotation);
        dummyOutline.scale.setScalar(o.radius * OUTLINE_SCALE);
        dummyOutline.updateMatrix();
        meshes[HOSTILE_COUNT + k].setMatrixAt(slot, dummyOutline.matrix);
      }
      KIND_COUNTS[k] = slot + 1;
    }

    // Counts and matrices refresh unconditionally: nine dirty flags per frame
    // is cheaper than bookkeeping, and this loop is a handful of stores.
    for (let k = 0; k < KIND_COUNT; k++) {
      const count = KIND_COUNTS[k];
      const mesh = meshes[k];
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (k < HOSTILE_COUNT) {
        const outline = meshes[HOSTILE_COUNT + k];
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
        ref={boostRef}
        args={[geometries.boost, materials.boost, CAPACITY]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={shieldRef}
        args={[geometries.shield, materials.shield, CAPACITY]}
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
