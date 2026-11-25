"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { physicsToScene3 } from "../lib/scale";
import { SATELLITES, orbitPath, propagate, periodSeconds } from "../lib/orbits";
import { playback } from "./playback";

export default function OrbitLines() {
  const markers = useRef<THREE.Group[]>([]);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  const paths = useMemo(() => SATELLITES.map((el) => {
    const pts = orbitPath(el, 160).map((p) => physicsToScene3(p.x, p.y, p.z, new THREE.Vector3()));
    const geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: el.color, transparent: true, opacity: 0.5, depthWrite: false }));
    line.frustumCulled = false;
    return { el, line, period: periodSeconds(el.aKm) };
  }), []);

  useFrame(() => {
    const t = playback.rows.length > 0 ? playback.sample().t : 0;
    SATELLITES.forEach((el, i) => {
      const group = markers.current[i];
      if (!group) return;
      const p = propagate(el, t);
      physicsToScene3(p.x, p.y, p.z, tmp);
      group.position.copy(tmp);
    });
  });

  return (
    <>
      {paths.map(({ el, line }, i) => (
        <group key={el.name}>
          <primitive object={line} />
          <group ref={(node) => { if (node) markers.current[i] = node; }}>
            <mesh>
              <sphereGeometry args={[0.24, 12, 8]} />
              <meshBasicMaterial color={el.color} />
            </mesh>
            <Html distanceFactor={45} style={{ fontSize: 9, color: el.color, whiteSpace: "nowrap" }}>{el.name}</Html>
          </group>
        </group>
      ))}
    </>
  );
}
