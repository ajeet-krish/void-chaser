"use client";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useEffect, useMemo, useState } from "react";
import { loadAssetUrl } from "../lib/asset-loader";
import { useGame } from "../game/store";

export function ShipModel({ url, scale = 1, active = false }: { url: string; scale?: number; active?: boolean }) {
  const { scene } = useGLTF(url);
  const throttle = useGame().ship.throttle;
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
    <group scale={scale} rotation={[0, Math.PI / 2, 0]}>
      <primitive object={ship} />
      {(active || throttle > 0) && (
        <mesh position={[-1.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.16, 0.7 * Math.max(0.35, throttle) + 0.2, 16]} />
          <meshBasicMaterial
            color="#8be9fd"
            transparent
            opacity={0.8}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

export default function Ship({ scale, active }: { scale?: number; active?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    loadAssetUrl("ship-model", "model/gltf-binary")
      .then(setUrl)
      .catch(() => {});
  }, []);

  if (url === null) return null;

  return <ShipModel url={url} scale={scale} active={active} />;
}
