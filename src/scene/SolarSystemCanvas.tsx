"use client";
import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type VignetteEffect } from "postprocessing";
import * as THREE from "three";
import { BODIES } from "../game/system";
import { gameStore, tickGame, useGame } from "../game/store";
import { mainRunner, RUNNER_TUNING } from "../game/runner";
import Planet from "./Planet";
import EndlessRig from "./EndlessRig";
import ObstacleStream from "./ObstacleStream";
import DustStreaks from "./DustStreaks";
import SpaceObjects from "./SpaceObjects";
import PlanetParade from "./PlanetParade";
import { textureManager } from "../lib/texture-manager";
import {
  heliocentricScenePosition,
  applyFloatingOrigin,
} from "../lib/scale";

type BodyDefLike = (typeof BODIES)[number];

const MOON_ORBIT_A_KM = 384400;
const MOON_N_RAD_S = 2.649e-6;
const MOON_PHASE0 = 0.6;

const originKmScratch = new THREE.Vector3();
const earthKmScratch = new THREE.Vector3();

function meanAnomalyRad(orbit: NonNullable<BodyDefLike["orbit"]>): number {
  return (orbit.meanAnomalyDeg * Math.PI) / 180;
}

function earthHeliocentricKm(out: THREE.Vector3): THREE.Vector3 {
  const earth = BODIES.find((body) => body.id === "earth");
  if (!earth?.orbit) return out.set(0, 0, 0);
  const orbit = earth.orbit;
  const eccentricAnomaly = solveKepler(meanAnomalyRad(orbit), orbit.e);
  return out.set(
    orbit.aKm * (Math.cos(eccentricAnomaly) - orbit.e),
    orbit.aKm * Math.sqrt(1 - orbit.e * orbit.e) * Math.sin(eccentricAnomaly),
    0,
  );
}

function solveKepler(meanAnomaly: number, eccentricity: number): number {
  let eccentricAnomaly = meanAnomaly;
  for (let i = 0; i < 6; i += 1) {
    const residual = eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly;
    const derivative = 1 - eccentricity * Math.cos(eccentricAnomaly);
    eccentricAnomaly -= residual / derivative;
  }
  return eccentricAnomaly;
}

function bodyHeliocentricKm(body: BodyDefLike, tS: number, out: THREE.Vector3): THREE.Vector3 {
  if (body.id === "moon") {
    const theta = tS * MOON_N_RAD_S + MOON_PHASE0;
    earthHeliocentricKm(earthKmScratch);
    return out
      .set(
        MOON_ORBIT_A_KM * Math.cos(theta),
        MOON_ORBIT_A_KM * Math.sin(theta),
        0,
      )
      .add(earthKmScratch);
  }
  if (!body.orbit) return out.set(0, 0, 0);
  const orbit = body.orbit;
  const eccentricAnomaly = solveKepler(meanAnomalyRad(orbit), orbit.e);
  return out.set(
    orbit.aKm * (Math.cos(eccentricAnomaly) - orbit.e),
    orbit.aKm * Math.sqrt(1 - orbit.e * orbit.e) * Math.sin(eccentricAnomaly),
    0,
  );
}

function selectedOriginKm(targetId: string | null, tS: number, out: THREE.Vector3): THREE.Vector3 {
  if (!targetId) return out.set(0, 0, 0);
  const body = BODIES.find((entry) => entry.id === targetId);
  if (!body) return out.set(0, 0, 0);
  return bodyHeliocentricKm(body, tS, out);
}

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
  const effectRef = useRef<VignetteEffect | null>(null);

  useFrame(() => {
    const effect = effectRef.current;
    if (!effect) return;
    const runner = mainRunner();
    const effSpeed =
      runner.speed *
      (runner.boostRemainingS > 0 ? RUNNER_TUNING.BOOST_FACTOR : 1);
    const s01 = clamp01(effSpeed / RUNNER_TUNING.SPEED_MAX);
    // Darkness tracks speed: subtle at cruise, heavy at cap and during boost.
    const darkness = 0.3 + 0.25 * s01;
    if (Math.abs(darkness - effect.darkness) > 0.005) {
      effect.darkness = darkness;
    }
  });

  return <Vignette ref={effectRef} eskil={false} offset={0.18} darkness={0.30} />;
}

function SceneGraph({ onSelectObject }: { onSelectObject?: (label: string) => void }) {
  const snapshot = useGame();
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);

  const earthPosition = useMemo(() => {
    const out = new THREE.Vector3();
    const earth = BODIES.find((body) => body.id === "earth");
    if (earth?.orbit) {
      heliocentricScenePosition(
        earth.orbit.aKm,
        earth.orbit.e,
        meanAnomalyRad(earth.orbit),
        out,
      );
    }
    return out;
  }, []);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    selectedOriginKm(snapshot.targetId, snapshot.tS, originKmScratch);
    applyFloatingOrigin(group, camera, originKmScratch);
  });

  return (
    <group ref={groupRef}>
      {BODIES.map((body) => (
        <Planet
          key={body.id}
          body={body}
          tS={snapshot.tS}
          manager={textureManager}
          selected={snapshot.targetId === body.id}
          onSelect={(id: string) => {
            gameStore.set({ targetId: id });
            onSelectObject?.(body.name);
          }}
          parentPosition={body.id === "moon" ? earthPosition : undefined}
        />
      ))}
    </group>
  );
}

export default function SolarSystemCanvas({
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
      style={{ width: "100%", height: "100%", background: "#070b14" }}
    >
      <color attach="background" args={["#070b14"]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[200, 120, 160]} intensity={2} />
      <Stars radius={400} depth={60} count={2500} factor={3} fade speed={0.2} />
      <Clock />
      <EndlessRig />
      <ObstacleStream />
      <DustStreaks />
      <PlanetParade />
      <SceneGraph onSelectObject={onSelectObject} />
      <SpaceObjects onSelectObject={onSelectObject} />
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
