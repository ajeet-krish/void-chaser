"use client";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { mainRunner } from "../game/runner";
import {
  SHIP_FLEET,
  shipSnapshot,
  subscribeShip,
  type ShipOption,
} from "../game/ship-select";

export function ShipModel({
  url,
  scale = 1,
  active = false,
  option,
}: {
  url: string;
  scale?: number;
  active?: boolean;
  option: ShipOption;
}) {
  const { scene } = useGLTF(url);
  const { ship, outline } = useMemo(() => {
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
        if ("roughness" in material) material.roughness = 0.38;
        if ("metalness" in material) material.metalness = 0.1;
        if (material instanceof THREE.MeshStandardMaterial) {
          if (material.map) {
            material.emissive.setHex(0xffffff);
            material.emissiveMap = material.map;
          } else {
            material.emissive.copy(material.color);
          }
          material.emissiveIntensity = 0.22;
          material.needsUpdate = true;
        }
      }
    });
    // Center the GLB's bounding box at the origin so leftover root node
    // translations in the source files don't offset the ship or make it orbit
    // when dragged on the title screen.
    cloned.updateMatrixWorld(true);
    const center = new THREE.Box3()
      .setFromObject(cloned)
      .getCenter(new THREE.Vector3());
    cloned.position.sub(center);

    const outlineClone = scene.clone(true);
    outlineClone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.material = Array.isArray(child.material)
        ? child.material.map(
            () =>
              new THREE.MeshBasicMaterial({
                color: "#FF3B30",
                side: THREE.BackSide,
                toneMapped: false,
              })
          )
        : new THREE.MeshBasicMaterial({
            color: "#FF3B30",
            side: THREE.BackSide,
            toneMapped: false,
          });
    });
    outlineClone.position.sub(center);
    return { ship: cloned, outline: outlineClone };
  }, [scene]);

  useEffect(() => {
    return () => {
      // Materials are per-instance clones; geometry is shared with the cached
      // GLB scene and must never be disposed here.
      for (const root of [ship, outline]) {
        root.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const materials = Array.isArray(child.material)
            ? child.material
            : [child.material];
          for (const material of materials) material.dispose();
        });
      }
    };
  }, [ship, outline]);

  const bodyRef = useRef<THREE.Group>(null);
  const outlineRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const runner = mainRunner();
    const iframeActive = runner.state === "flying" && runner.iFramesS > 0;
    if (bodyRef.current) {
      bodyRef.current.visible =
        runner.state !== "crashed" &&
        (!iframeActive || Math.floor(runner.iFramesS * 12) % 2 === 0);
    }
    if (outlineRef.current) {
      outlineRef.current.visible = iframeActive;
    }
  });

  return (
    <group scale={scale * option.scale}>
      <group ref={bodyRef}>
        <group rotation={[0, Math.PI / 2 + option.rotationY, 0]}>
          <primitive object={ship} />
        </group>
        {active && (
          <group rotation={[0, Math.PI / 2, 0]}>
            <mesh position={[option.engineOffsetX, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.16, 0.445, 16]} />
              <meshBasicMaterial
                color="#8be9fd"
                transparent
                opacity={0.8}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        )}
      </group>
      <group ref={outlineRef} visible={false} scale={1.06}>
        <group rotation={[0, Math.PI / 2 + option.rotationY, 0]}>
          <primitive object={outline} dispose={null} />
        </group>
      </group>
    </group>
  );
}

export default function Ship({ scale, active }: { scale?: number; active?: boolean }) {
  const option = useSyncExternalStore(subscribeShip, shipSnapshot, shipSnapshot);
  const url = `/models/${option.file}`;

  useEffect(() => {
    const idx = SHIP_FLEET.findIndex((s) => s.id === option.id);
    if (idx >= 0) {
      const prev = SHIP_FLEET[(idx - 1 + SHIP_FLEET.length) % SHIP_FLEET.length];
      const next = SHIP_FLEET[(idx + 1) % SHIP_FLEET.length];
      useGLTF.preload(`/models/${prev.file}`);
      useGLTF.preload(`/models/${next.file}`);
    }
  }, [option.id]);

  return (
    <ShipModel
      key={option.id}
      url={url}
      scale={scale}
      active={active}
      option={option}
    />
  );
}
