"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { warpRadiusKm } from "../lib/scale";

const ORBITS = [
  { name: "LEO", km: 6771, color: "#8be9fd", speed: 0.0008, sats: ["ISS", "Hubble"] },
  { name: "MEO", km: 20200, color: "#bd93f9", speed: 0.0004, sats: ["GPS-1", "Galileo"] },
  { name: "GEO", km: 42164, color: "#ffb86c", speed: 0.0002, sats: ["GOES", "Tiangong"] },
  { name: "HEO", km: 26560, color: "#50fa7b", speed: 0.0003, sats: ["Molniya", "Starlink"] }
];

export default function OrbitLines() {
  const groups = useRef<THREE.Group[]>([]);

  const rings = useMemo(() => ORBITS.map((orbit) => {
    const radius = warpRadiusKm(orbit.km);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i += 1) {
      const a = (i / 128) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: orbit.color, transparent: true, opacity: 0.55, depthWrite: false }));
    line.frustumCulled = false;
    return { orbit, radius, line };
  }), []);

  useFrame((_, delta) => {
    rings.forEach(({ orbit }, i) => {
      const group = groups.current[i];
      if (!group) return;
      group.children.forEach((child, j) => {
        const angle = (child.userData.baseAngle || 0) + orbit.speed * delta * 1000 * (j + 1);
        const r = child.userData.radius as number;
        child.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
      });
    });
  });

  return (
    <>
      {rings.map(({ orbit, radius, line }, i) => (
        <group key={orbit.name}>
          <primitive object={line} />
          <group ref={(el) => { if (el) groups.current[i] = el; }}>
            {orbit.sats.map((name, j) => (
              <group
                key={name}
                userData={{ baseAngle: (j / orbit.sats.length) * Math.PI * 2 + i * 0.4, radius: radius * (1 + (j % 2) * 0.04) }}
              >
                <mesh>
                  <sphereGeometry args={[0.22, 12, 8]} />
                  <meshBasicMaterial color={orbit.color} />
                </mesh>
                <Html distanceFactor={40} style={{ fontSize: 9, color: orbit.color, whiteSpace: "nowrap" }}>{name}</Html>
              </group>
            ))}
          </group>
        </group>
      ))}
    </>
  );
}
