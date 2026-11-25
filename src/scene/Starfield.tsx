"use client";
import { useMemo } from "react";
import { Stars } from "@react-three/drei";
import * as THREE from "three";

export default function Starfield() {
  const points = useMemo(() => {
    const count = 600;
    const positions = new Float32Array(count * 3);
    let seed = 20261124;
    const next = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i += 1) {
      const u = next() * 2 - 1;
      const theta = next() * Math.PI * 2;
      const ring = Math.sqrt(Math.max(0, 1 - u * u));
      const radius = 3000 + (next() - 0.5) * 120;
      positions[i * 3] = Math.cos(theta) * ring * radius;
      positions[i * 3 + 1] = u * radius;
      positions[i * 3 + 2] = Math.sin(theta) * ring * radius;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);

  return (
    <>
      <Stars radius={2500} depth={150} count={5000} factor={5} saturation={0} fade speed={0.3} />
      <points geometry={points} frustumCulled={false}>
        <pointsMaterial color="#f8f8f2" size={1.2} sizeAttenuation={false} transparent opacity={0.75} depthWrite={false} />
      </points>
    </>
  );
}
