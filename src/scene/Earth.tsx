"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { EARTH_RADIUS_UNITS } from "../lib/scale";
import { makeEarthTexture, makeGlowTexture } from "../lib/textures";

const EARTH_CDN = "https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg";

export default function Earth({ playing }: { playing: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const procedural = useMemo(() => makeEarthTexture(), []);
  const glowTexture = useMemo(() => makeGlowTexture("rgba(139,233,253,0.85)", "rgba(139,233,253,0.26)", "rgba(139,233,253,0)"), []);
  const [texture, setTexture] = useState<THREE.Texture | null>(procedural);

  useEffect(() => {
    let active = true;
    new THREE.TextureLoader().load(
      EARTH_CDN,
      (loaded) => {
        if (!active) return;
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 8;
        setTexture(loaded);
      },
      undefined,
      () => { if (active) setTexture(procedural); }
    );
    return () => { active = false; };
  }, [procedural]);

  useFrame((_, delta) => {
    if (mesh.current && playing) mesh.current.rotation.y += delta * 0.02;
  });

  return (
    <group>
      <mesh ref={mesh}>
        <sphereGeometry args={[EARTH_RADIUS_UNITS, 64, 48]} />
        <meshStandardMaterial map={texture || undefined} color={texture ? "#ffffff" : "#12365F"} roughness={0.9} metalness={0.04} />
      </mesh>
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS_UNITS * 1.03, 48, 32]} />
        <meshBasicMaterial color="#8be9fd" transparent opacity={0.08} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {glowTexture && (
        <sprite scale={[EARTH_RADIUS_UNITS * 5, EARTH_RADIUS_UNITS * 5, 1]}>
          <spriteMaterial map={glowTexture} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
    </group>
  );
}
