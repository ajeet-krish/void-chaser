"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { moonScenePosition } from "../lib/scale";
import { makeMoonTexture } from "../lib/textures";
import { playback } from "./playback";

const MOON_CDN = "https://threejs.org/examples/textures/planets/moon_1024.jpg";

export default function Moon() {
  const group = useRef<THREE.Group>(null);
  const procedural = useMemo(() => makeMoonTexture(), []);
  const [texture, setTexture] = useState<THREE.Texture | null>(procedural);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    let active = true;
    new THREE.TextureLoader().load(
      MOON_CDN,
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

  useFrame(() => {
    if (!group.current) return;
    const t = playback.rows.length > 0 ? playback.sample().t : 0;
    moonScenePosition(t, tmp);
    group.current.position.copy(tmp);
  });

  return (
    <group ref={group}>
      <mesh>
        <sphereGeometry args={[2.6, 32, 24]} />
        <meshStandardMaterial map={texture || undefined} color={texture ? "#ffffff" : "#9aa3ad"} roughness={1} />
      </mesh>
      <Html distanceFactor={120} style={{ fontSize: 11, color: "#bd93f9", whiteSpace: "nowrap" }}>MOON</Html>
    </group>
  );
}
