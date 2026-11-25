"use client";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useEffect, useMemo, useState } from "react";
import { loadAssetUrl } from "../lib/asset-loader";

function ShipModel({ url, scale = 1 }: { url: string; scale?: number }) {
  const { scene } = useGLTF(url);
  const ship = useMemo(() => {
    const cloned = scene.clone(true);
    cloned.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = false;
      child.material = Array.isArray(child.material)
        ? child.material.map((m) => m.clone())
        : child.material.clone();
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const material of materials) {
        if ("roughness" in material) material.roughness = 0.45;
        if ("metalness" in material) material.metalness = 0.35;
      }
    });
    return cloned;
  }, [scene]);

  return (
    <group scale={scale} rotation={[0, -Math.PI / 2, 0]}>
      <primitive object={ship} />
    </group>
  );
}

export default function Ship({ scale }: { scale?: number }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    loadAssetUrl("ship-model", "model/gltf-binary")
      .then(setUrl)
      .catch(() => {});
  }, []);

  if (url === null) return null;

  return <ShipModel url={url} scale={scale} />;
}
