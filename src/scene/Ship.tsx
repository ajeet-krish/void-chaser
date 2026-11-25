"use client";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useMemo } from "react";

const MODEL_URL = "/models/imperial-eagle.glb";

useGLTF.preload(MODEL_URL);

export default function Ship({ scale = 1 }: { scale?: number }) {
  const { scene } = useGLTF(MODEL_URL);
  const ship = useMemo(() => scene.clone(true), [scene]);

  ship.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = false;
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    for (const material of materials) {
      if ("roughness" in material) material.roughness = 0.45;
      if ("metalness" in material) material.metalness = 0.35;
    }
  });

  return (
    <group scale={scale} rotation={[0, -Math.PI / 2, 0]}>
      <primitive object={ship} />
    </group>
  );
}
