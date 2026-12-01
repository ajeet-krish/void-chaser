"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getStream, activeObstacles, STREAM_TUNING } from "../game/stream";

const CAPACITY = STREAM_TUNING.POOL_CAPACITY;
const GOLDEN_RATIO = 0.6180339887;
const TINT_FLOOR = 0.75;
const TINT_SPAN = 0.25;
const KINDS = ["asteroid", "satellite", "debris", "coin", "boost"] as const;
const KIND_COUNT = KINDS.length;
const KIND_COUNTS = new Array<number>(KIND_COUNT).fill(0);
const COIN_SPIN_RATE = 2.5;
const BOOST_SPIN_RATE = 1.5;
const BOOST_YAW_RATE = 2;

const dummy = new THREE.Object3D();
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
  const meshesRef = useRef<THREE.InstancedMesh[]>([]);
  const colorsFilledRef = useRef(false);

  const geometries = useMemo(() => {
    const coin = new THREE.CylinderGeometry(1.0, 1.0, 0.22, 20);
    // Bake the disc face along Z so the approaching ship sees the coin face-on.
    coin.rotateX(Math.PI / 2);
    return {
      asteroid: new THREE.IcosahedronGeometry(1, 1),
      satellite: new THREE.BoxGeometry(1.6, 0.7, 0.7),
      debris: new THREE.TetrahedronGeometry(1, 0),
      coin,
      boost: new THREE.OctahedronGeometry(1.0, 0),
    };
  }, []);

  const materials = useMemo(
    () => ({
      asteroid: new THREE.MeshStandardMaterial({
        color: "#2E323A",
        flatShading: true,
        roughness: 0.95,
        metalness: 0.05,
      }),
      satellite: new THREE.MeshStandardMaterial({
        color: "#454C58",
        roughness: 0.4,
        metalness: 0.7,
      }),
      debris: new THREE.MeshStandardMaterial({
        color: "#3E2A20",
        roughness: 0.8,
        metalness: 0.2,
      }),
      coin: new THREE.MeshStandardMaterial({
        color: "#FFD84D",
        emissive: "#7A5A00",
        emissiveIntensity: 0.7,
        metalness: 0.9,
        roughness: 0.3,
      }),
      boost: new THREE.MeshStandardMaterial({
        color: "#9AF0FF",
        emissive: "#2FB6E8",
        emissiveIntensity: 1.0,
        metalness: 0.3,
        roughness: 0.2,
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
    if (!asteroid || !satellite || !debris || !coin || !boost) return;
    const meshes = meshesRef.current;
    meshes.length = 0;
    meshes.push(asteroid, satellite, debris, coin, boost);
    if (colorsFilledRef.current) return;
    // Hostile meshes take the golden-ratio tint; emissive pickups stay uniform
    // so every coin and boost glows the same at speed.
    fillInstanceColors(asteroid);
    fillInstanceColors(satellite);
    fillInstanceColors(debris);
    colorsFilledRef.current = true;
  }, []);

  useFrame((state) => {
    const meshes = meshesRef.current;
    if (meshes.length !== KIND_COUNT) return;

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
        dummy.rotation.set(0, 0, elapsed * COIN_SPIN_RATE + o.yaw);
      } else if (o.kind === "boost") {
        dummy.rotation.set(
          elapsed * BOOST_SPIN_RATE,
          o.yaw + elapsed * BOOST_YAW_RATE,
          0
        );
      } else {
        dummy.rotation.set(o.yaw * 0.3, o.yaw + o.spin * elapsed, o.yaw * 0.7);
      }
      dummy.scale.setScalar(o.radius);
      dummy.updateMatrix();

      meshes[k].setMatrixAt(slot, dummy.matrix);
      KIND_COUNTS[k] = slot + 1;
    }

    // Counts and matrices refresh unconditionally: five dirty flags per frame
    // is cheaper than bookkeeping, and this loop is a handful of stores.
    for (let k = 0; k < KIND_COUNT; k++) {
      const mesh = meshes[k];
      mesh.count = KIND_COUNTS[k];
      mesh.instanceMatrix.needsUpdate = true;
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
    </group>
  );
}
