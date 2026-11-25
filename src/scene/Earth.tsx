"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { EARTH_RADIUS_UNITS } from "../lib/scale";
import { makeEarthTexture, makeGlowTexture } from "../lib/textures";

export default function Earth({ playing }: { playing: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => makeEarthTexture(), []);
  const glowTexture = useMemo(() => makeGlowTexture("rgba(77,224,192,0.85)", "rgba(77,224,192,0.26)", "rgba(77,224,192,0)"), []);
  useFrame((_, delta) => { if (mesh.current && playing) mesh.current.rotation.y += delta * 0.02; });
  return (
    <group>
      <mesh ref={mesh}>
        <sphereGeometry args={[EARTH_RADIUS_UNITS, 64, 48]} />
        <meshStandardMaterial map={texture || undefined} color={texture ? "#ffffff" : "#12365F"} roughness={0.85} metalness={0} />
      </mesh>
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS_UNITS * 1.03, 48, 32]} />
        <meshBasicMaterial color="#4DE0C0" transparent opacity={0.08} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {glowTexture && (
        <sprite scale={[EARTH_RADIUS_UNITS * 5, EARTH_RADIUS_UNITS * 5, 1]}>
          <spriteMaterial map={glowTexture} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
    </group>
  );
}
