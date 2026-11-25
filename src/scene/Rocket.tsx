"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { physicsToScene } from "../lib/scale";
import { playback } from "./playback";

export default function Rocket() {
  const group = useRef<THREE.Group>(null);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const next = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!group.current || playback.rows.length === 0) return;
    const s = playback.sample();
    physicsToScene(s.x, s.y, pos);
    physicsToScene(s.x + s.vx * 10, s.y + s.vy * 10, next);
    const span = pos.distanceTo(next);
    group.current.position.copy(pos);
    if (span > 1e-6) group.current.lookAt(next);
  });
  return (
    <group ref={group}>
      <mesh rotation={[Math.PI/2, 0, 0]}>
        <coneGeometry args={[0.45, 1.4, 12]} />
        <meshBasicMaterial color="#FF6B35" />
      </mesh>
    </group>
  );
}
