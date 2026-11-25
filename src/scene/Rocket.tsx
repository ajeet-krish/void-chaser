"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { physicsToScene } from "../lib/scale";
import { playback } from "./playback";

export default function Rocket() {
  const group = useRef<THREE.Group>(null);
  const plume = useRef<THREE.Mesh>(null);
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
    if (plume.current) {
      const scale = 0.2 + Math.max(0, Math.min(1, s.throttle)) * 1.8;
      plume.current.scale.set(1, 1, scale);
      plume.current.visible = s.throttle > 0.05;
    }
  });

  return (
    <group ref={group}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.42, 1.3, 12]} />
        <meshBasicMaterial color="#ffb86c" />
      </mesh>
      <mesh ref={plume} position={[0, 0, -1.4]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.24, 1.6, 10]} />
        <meshBasicMaterial color="#ff5555" transparent opacity={0.75} depthWrite={false} />
      </mesh>
    </group>
  );
}
