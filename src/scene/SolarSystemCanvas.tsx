"use client";
import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { BODIES } from "../game/system";
import { gameStore, tickGame, useGame } from "../game/store";
import Planet from "./Planet";
import SatelliteField from "./SatelliteField";
import DebrisField from "./DebrisField";
import ShipModel from "./Ship";
import { TextureManager, makeGlowTexture } from "../lib/textures";
import {
  physicsToScene3,
  heliocentricScenePosition,
  applyFloatingOrigin,
} from "../lib/scale";
import type { SatelliteRecord, DebrisFieldDef } from "../game/types";

type BodyDefLike = (typeof BODIES)[number];

const textureManager = new TextureManager();

const MOON_ORBIT_A_KM = 384400;
const MOON_N_RAD_S = 2.649e-6;
const MOON_PHASE0 = 0.6;

const FOCUS_OFFSET = new THREE.Vector3(18, 12, 24);
const CHASE_OFFSET = new THREE.Vector3(2.5, 1.8, 4);
const FOCUS_SNAP_DISTANCE = 0.4;
const FOCUS_LERP_RATE = 3;

const shipScratch = new THREE.Vector3();
const shipDirection = new THREE.Vector3();
const shipForward = new THREE.Vector3(0, 0, -1);
const focusTarget = new THREE.Vector3();
const focusCamera = new THREE.Vector3();
const focusOrigin = new THREE.Vector3();
const focusOriginScene = new THREE.Vector3();
const originKmScratch = new THREE.Vector3();
const earthKmScratch = new THREE.Vector3();
const earthSceneScratch = new THREE.Vector3();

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

function bodyScenePosition(body: BodyDefLike, tS: number, out: THREE.Vector3): THREE.Vector3 {
  if (body.id === "moon") {
    const theta = tS * MOON_N_RAD_S + MOON_PHASE0;
    physicsToScene3(
      MOON_ORBIT_A_KM * Math.cos(theta),
      MOON_ORBIT_A_KM * Math.sin(theta),
      0,
      out,
    );
    const earth = BODIES.find((entry) => entry.id === "earth");
    if (earth?.orbit) {
      heliocentricScenePosition(
        earth.orbit.aKm,
        earth.orbit.e,
        meanAnomalyRad(earth.orbit),
        earthSceneScratch,
      );
      out.add(earthSceneScratch);
    }
    return out;
  }
  if (!body.orbit) return out.set(0, 0, 0);
  return heliocentricScenePosition(
    body.orbit.aKm,
    body.orbit.e,
    meanAnomalyRad(body.orbit),
    out,
  );
}

function Clock() {
  useFrame((_, delta) => {
    tickGame(delta);
  });
  return null;
}

function Ship() {
  const snapshot = useGame();
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const [xKm, yKm, zKm] = snapshot.ship.posKm;
    physicsToScene3(xKm, yKm, zKm, shipScratch);
    group.position.copy(shipScratch);

    const [vx, vy, vz] = snapshot.ship.velKms;
    const speed = Math.hypot(vx, vy, vz);
    if (speed > 1e-6) {
      shipDirection.set(vx, vz, -vy).normalize();
      group.quaternion.setFromUnitVectors(shipForward, shipDirection);
    }
  });

  return (
    <group ref={groupRef} scale={0.35}>
      <ShipModel />
    </group>
  );
}

function CameraFocus({ followShip }: { followShip?: boolean }) {
  const snapshot = useGame();
  const { camera, controls } = useThree();
  const lastTargetRef = useRef<string | null>(null);
  const focusingRef = useRef(false);

  useFrame((_, delta) => {
    const orbit = controls as unknown as { target: THREE.Vector3 } | null;
    if (!orbit) return;

    if (followShip) {
      const [sx, sy, sz] = snapshot.ship.posKm;
      physicsToScene3(sx, sy, sz, focusTarget);
      focusCamera.copy(focusTarget).add(CHASE_OFFSET);
      const blend = 1 - Math.exp(-Math.max(delta, 0) * FOCUS_LERP_RATE);
      orbit.target.lerp(focusTarget, blend);
      camera.position.lerp(focusCamera, blend);
      return;
    }

    const targetId = snapshot.targetId;
    if (targetId !== lastTargetRef.current) {
      lastTargetRef.current = targetId;
      focusingRef.current = targetId !== null;
    }
    if (!focusingRef.current || !targetId) return;

    const body = BODIES.find((entry) => entry.id === targetId);
    if (!body) {
      focusingRef.current = false;
      return;
    }

    bodyScenePosition(body, snapshot.tS, focusTarget);
    selectedOriginKm(targetId, snapshot.tS, focusOrigin);
    physicsToScene3(focusOrigin.x, focusOrigin.y, focusOrigin.z, focusOriginScene);
    focusTarget.sub(focusOriginScene);
    focusCamera.copy(focusTarget).add(FOCUS_OFFSET);

    const blend = 1 - Math.exp(-Math.max(delta, 0) * FOCUS_LERP_RATE);
    orbit.target.lerp(focusTarget, blend);
    camera.position.lerp(focusCamera, blend);

    if (
      orbit.target.distanceTo(focusTarget) < FOCUS_SNAP_DISTANCE &&
      camera.position.distanceTo(focusCamera) < FOCUS_SNAP_DISTANCE
    ) {
      focusingRef.current = false;
    }
  });

  return null;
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
      <SatelliteField
        onSelect={(record: SatelliteRecord) => {
          onSelectObject?.(record.name);
          gameStore.set({ hoverId: record.id });
        }}
        selectedId={snapshot.hoverId}
      />
      <DebrisField
        onSelectField={(field: DebrisFieldDef) => {
          onSelectObject?.(field.name);
        }}
      />
    </group>
  );
}

export default function SolarSystemCanvas({
  onSelectObject,
  followShip,
}: {
  onSelectObject?: (label: string) => void;
  followShip?: boolean;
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
      <Ship />
      <CameraFocus followShip={followShip} />
      <SceneGraph onSelectObject={onSelectObject} />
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
      </EffectComposer>
    </Canvas>
  );
}
