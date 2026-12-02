"use client";
import { useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode, VignetteEffect } from "postprocessing";
import { tickGame } from "../game/store";
import { mainRunner, RUNNER_TUNING } from "../game/runner";
import EndlessRig from "./EndlessRig";
import ObstacleStream from "./ObstacleStream";
import CorridorEdges from "./CorridorEdges";
import DustStreaks from "./DustStreaks";
import SpaceBackdrop from "./SpaceBackdrop";
import PlanetParade from "./PlanetParade";
import AstronautParade from "./AstronautParade";

function Clock() {
  useFrame((_, delta) => {
    tickGame(delta);
  });
  return null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 1);
}

function SpeedVignette() {
  const effect = useMemo(() => new VignetteEffect({ offset: 0.18, darkness: 0.3 }), []);

  useFrame(() => {
    const runner = mainRunner();
    const effSpeed =
      runner.speed *
      (runner.slowmoRemainingS > 0 ? RUNNER_TUNING.SLOWMO_FACTOR : 1);
    const s01 = clamp01(effSpeed / RUNNER_TUNING.SPEED_MAX);
    // Darkness tracks speed: subtle at cruise, heavy at cap, lighter during slow motion.
    const darkness = 0.3 + 0.25 * s01;
    if (Math.abs(darkness - effect.darkness) > 0.005) {
      effect.darkness = darkness;
    }
  });

  return <primitive object={effect} />;
}

export default function SolarSystemCanvas({
  // Endless mode has no selectable objects; kept for signature compatibility with VoidChaserApp.
  onSelectObject,
  // The free camera toggle is accepted for API compatibility and ignored by the endless rig.
  freeCamera,
}: {
  onSelectObject?: (label: string) => void;
  freeCamera?: boolean;
}) {
  return (
    <Canvas
      camera={{ position: [40, 24, 60], fov: 45, near: 0.1, far: 20000 }}
      gl={{ antialias: true, logarithmicDepthBuffer: true }}
      style={{ width: "100%", height: "100%", background: "#05060f" }}
    >
      <color attach="background" args={["#05060f"]} />
      <SpaceBackdrop />
      <ambientLight intensity={0.6} />
      <hemisphereLight args={["#cce8ff", "#383058", 0.9]} />
      <directionalLight position={[200, 120, 160]} intensity={2.2} />
      <Stars radius={400} depth={60} count={6000} factor={2} fade speed={0.2} />
      <Clock />
      <EndlessRig />
      <ObstacleStream />
      <CorridorEdges />
      <DustStreaks />
      <PlanetParade />
      <AstronautParade />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.06}
        minDistance={2}
        maxDistance={900}
        target={[0, 0, 0]}
      />
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom intensity={0.85} luminanceThreshold={0.55} luminanceSmoothing={0.3} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SpeedVignette />
      </EffectComposer>
    </Canvas>
  );
}
