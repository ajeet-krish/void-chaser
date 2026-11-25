"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import Earth from "./Earth";
import Moon from "./Moon";
import OrbitRibbon from "./OrbitRibbon";
import Rocket from "./Rocket";
import Starfield from "./Starfield";
import OrbitLines from "./OrbitLines";
import CameraRig from "./CameraRig";
import { playback } from "./playback";

function Clock() {
  useFrame((_, delta) => {
    playback.advance(delta * 1000);
  });
  return null;
}

export default function SceneCanvas({ playing, dest }: { playing: boolean; dest: number }) {
  return (
    <Canvas
      camera={{ position: [16, 10, 22], fov: 45, near: 0.1, far: 20000 }}
      gl={{ antialias: true }}
      style={{ width: "100%", height: "100%", background: "#0B1024" }}
    >
      <color attach="background" args={["#0B1024"]} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[200, 80, 120]} intensity={2.2} />
      <Starfield />
      <CameraRig dest={dest} />
      <Clock />
      <Earth playing={playing} />
      <Moon />
      <OrbitLines />
      <OrbitRibbon />
      <Rocket />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.06}
        minDistance={9}
        maxDistance={1500}
        target={[0, 0, 0]}
      />
    </Canvas>
  );
}
