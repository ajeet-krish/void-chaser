"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { moonScenePosition } from "../lib/scale";
import { makeMoonTexture } from "../lib/textures";
import { playback } from "./playback";

export default function Moon() {
  const group = useRef<THREE.Group>(null);
  const texture = useMemo(() => makeMoonTexture(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!group.current) return;
    const t = playback.rows.length > 0 ? playback.sample().t : 0;
    moonScenePosition(t, tmp);
    group.current.position.copy(tmp);
  });
  return (
    <group ref={group}>
      <mesh>
        <sphereGeometry args={[1.737, 32, 24]} />
        <meshStandardMaterial map={texture || undefined} color={texture ? "#ffffff" : "#9AA3AD"} roughness={1} />
      </mesh>
    </group>
  );
}
