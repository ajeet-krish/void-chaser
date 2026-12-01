"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getStream, activeObstacles, STREAM_TUNING } from "../game/stream";

const CAPACITY = STREAM_TUNING.POOL_CAPACITY;
const GOLDEN_RATIO = 0.6180339887;
const TINT_FLOOR = 0.75;
const TINT_SPAN = 0.25;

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
  const colorsFilledRef = useRef(false);

  const geometries = useMemo(
    () => ({
      asteroid: new THREE.IcosahedronGeometry(1, 1),
      satellite: new THREE.BoxGeometry(1.6, 0.7, 0.7),
      debris: new THREE.TetrahedronGeometry(1, 0),
    }),
    []
  );

  const materials = useMemo(
    () => ({
      asteroid: new THREE.MeshStandardMaterial({
        color: "#8a8f98",
        flatShading: true,
        roughness: 0.95,
        metalness: 0.05,
      }),
      satellite: new THREE.MeshStandardMaterial({
        color: "#b9c2cc",
        roughness: 0.4,
        metalness: 0.7,
      }),
      debris: new THREE.MeshStandardMaterial({
        color: "#a06a4a",
        roughness: 0.8,
        metalness: 0.2,
      }),
    }),
    []
  );

  useEffect(() => {
    if (colorsFilledRef.current) return;
    const asteroid = asteroidRef.current;
    const satellite = satelliteRef.current;
    const debris = debrisRef.current;
    if (!asteroid || !satellite || !debris) return;
    fillInstanceColors(asteroid);
    fillInstanceColors(satellite);
    fillInstanceColors(debris);
    colorsFilledRef.current = true;
  }, []);

  useFrame((state) => {
    const asteroid = asteroidRef.current;
    const satellite = satelliteRef.current;
    const debris = debrisRef.current;
    if (!asteroid || !satellite || !debris) return;

    const s = getStream();
    const list = activeObstacles(s);
    const elapsed = state.clock.elapsedTime;
    let asteroidCount = 0;
    let satelliteCount = 0;
    let debrisCount = 0;

    for (let i = 0; i < s.activeCount; i++) {
      const o = list[i];
      if (!o) continue;
      dummy.position.set(o.x, o.y, o.z);
      dummy.rotation.set(o.yaw * 0.3, o.yaw + o.spin * elapsed, o.yaw * 0.7);
      dummy.scale.setScalar(o.radius);
      dummy.updateMatrix();

      if (o.kind === "asteroid") {
        if (asteroidCount >= CAPACITY) continue;
        asteroid.setMatrixAt(asteroidCount, dummy.matrix);
        asteroidCount++;
      } else if (o.kind === "satellite") {
        if (satelliteCount >= CAPACITY) continue;
        satellite.setMatrixAt(satelliteCount, dummy.matrix);
        satelliteCount++;
      } else {
        if (debrisCount >= CAPACITY) continue;
        debris.setMatrixAt(debrisCount, dummy.matrix);
        debrisCount++;
      }
    }

    // Counts and matrices refresh unconditionally: three dirty flags per frame
    // is cheaper than bookkeeping, and the loop below is a handful of stores.
    asteroid.count = asteroidCount;
    satellite.count = satelliteCount;
    debris.count = debrisCount;
    asteroid.instanceMatrix.needsUpdate = true;
    satellite.instanceMatrix.needsUpdate = true;
    debris.instanceMatrix.needsUpdate = true;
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
    </group>
  );
}
