"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { DEBRIS_FIELDS } from "../game/system";
import { physicsToScene3 } from "../lib/scale";
import type { DebrisFieldDef } from "../game/types";

const MAX_TOTAL_INSTANCES = 2500;
const EARTH_RADIUS_KM = 6371;
const FRAGMENT_RADIUS = 0.035;
const FRAGMENT_DETAIL = 0;
const ORBIT_SPIN_RATE = 0.012;

const scratch = new THREE.Object3D();
const scratchPosition = new THREE.Vector3();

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

interface BuiltField {
  field: DebrisFieldDef;
  mesh: THREE.InstancedMesh;
}

export default function DebrisField({ onSelectField }: { onSelectField?: (field: DebrisFieldDef) => void; }) {
  const { group, fields, motionQuery } = useMemo(() => {
    const group = new THREE.Group();
    group.name = "debris-fields";
    const fields: BuiltField[] = [];
    let budget = MAX_TOTAL_INSTANCES;
    DEBRIS_FIELDS.forEach((field, index) => {
      if (budget <= 0) return;
      const count = Math.min(Math.max(Math.floor(field.count), 0), budget);
      if (count === 0) return;
      budget -= count;

      const geometry = new THREE.OctahedronGeometry(FRAGMENT_RADIUS, FRAGMENT_DETAIL);
      const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color(field.color),
        transparent: true,
        opacity: 0.75,
      });
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.name = `debris-${field.id}`;
      mesh.frustumCulled = false;

      const random = mulberry32((field.seed + index * 0x9e3779b9) >>> 0);
      const inclination = THREE.MathUtils.degToRad(field.inclinationDeg);
      const cosInc = Math.cos(inclination);
      const sinInc = Math.sin(inclination);
      const altMin = field.altitudeKm[0];
      const altMax = field.altitudeKm[1];

      for (let i = 0; i < count; i += 1) {
        const phase = random() * Math.PI * 2;
        const altitudeKm = altMin + random() * (altMax - altMin);
        const radiusKm = EARTH_RADIUS_KM + altitudeKm;
        const xKm = radiusKm * Math.cos(phase);
        const planeKm = radiusKm * Math.sin(phase);
        const yKm = planeKm * cosInc;
        const zKm = planeKm * sinInc;
        physicsToScene3(xKm, yKm, zKm, scratchPosition);
        scratch.position.copy(scratchPosition);
        scratch.rotation.set(
          random() * Math.PI * 2,
          random() * Math.PI * 2,
          random() * Math.PI * 2,
        );
        scratch.scale.setScalar(0.65 + random() * 0.8);
        scratch.updateMatrix();
        mesh.setMatrixAt(i, scratch.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      fields.push({ field, mesh });
    });

    const motionQuery =
      typeof window === "undefined" ? null : window.matchMedia("(prefers-reduced-motion: reduce)");
    return { group, fields, motionQuery };
  }, []);

  useFrame((_, delta) => {
    if (motionQuery?.matches) return;
    group.rotation.y += delta * ORBIT_SPIN_RATE;
  });

  return (
    <primitive object={group}>
      {fields.map(({ field, mesh }) => (
        <primitive
          key={field.id}
          object={mesh}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation();
            onSelectField?.(field);
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        />
      ))}
    </primitive>
  );
}
