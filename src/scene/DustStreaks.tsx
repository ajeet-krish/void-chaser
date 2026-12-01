"use client";

import { useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mainRunner, RUNNER_TUNING } from "../game/runner";

// Camera-local dust: every frame the group copies the camera transform, so the
// streaks live in eye space while the pinned ship lets the world stream past
// them toward +Z. Length scales with speed because streak elongation stands in
// for motion blur: it grows with the distance covered per frame, so an idle
// drift reads as floating motes and full boost reads as warp lines.

const STREAKS = 800;
const RING_MIN = 4;
const RING_MAX = 60;
const DEPTH = 300;
const CORE_SLOPE = 0.105;
const TAIL_BASE = 2;
const TAIL_SPAN = 38;
const RECYCLE_BEHIND = 4;
const OPACITY_BASE = 0.12;
const OPACITY_SPAN = 0.58;
const STREAK_COLOR = "#cfe8ff";

const streakX = new Float32Array(STREAKS);
const streakY = new Float32Array(STREAKS);
const streakZ = new Float32Array(STREAKS);
const positionArray = new Float32Array(STREAKS * 12);

let frameBoost = false;
let frameEffSpeed = 0;
let frameSpeed01 = 0;
let frameTail = 0;
let frameDt = 0;
let frameAdvance = 0;
let loopIndex = 0;
let loopX = 0;
let loopY = 0;
let loopZA = 0;
let loopZB = 0;
let loopRadius = 0;
let loopMin = 0;
let loopScaleA = 0;
let loopScaleB = 0;
let loopOffset = 0;
let loopGuard = 0;

function frac(value: number): number {
  return value - Math.floor(value);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

for (let i = 0; i < STREAKS; i += 1) {
  const angle = i * 2.39996;
  const radius = RING_MIN + (RING_MAX - RING_MIN) * frac(i * 0.6180339887);
  streakX[i] = Math.cos(angle) * radius;
  streakY[i] = Math.sin(angle) * radius;
  streakZ[i] = -DEPTH * frac(i * 0.7548776662);
}

export default function DustStreaks() {
  const { camera } = useThree();
  const { lines, material, positionAttr } = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(positionArray, 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", attribute);
    geometry.setDrawRange(0, STREAKS * 2);
    const lineMaterial = new THREE.LineBasicMaterial({
      color: new THREE.Color(STREAK_COLOR),
      transparent: true,
      opacity: OPACITY_BASE,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const lineObject = new THREE.LineSegments(geometry, lineMaterial);
    lineObject.name = "dust-streaks";
    lineObject.frustumCulled = false;
    return { lines: lineObject, material: lineMaterial, positionAttr: attribute };
  }, []);

  useFrame((_state, delta) => {
    const runner = mainRunner();
    frameBoost = runner.boostRemainingS > 0;
    frameEffSpeed = frameBoost
      ? runner.speed * RUNNER_TUNING.BOOST_FACTOR
      : runner.speed;
    frameSpeed01 = clamp01(frameEffSpeed / RUNNER_TUNING.SPEED_MAX);
    frameDt = Number.isFinite(delta) && delta > 0 ? Math.min(delta, 0.1) : 0;

    if (frameDt > 0) {
      frameAdvance =
        Number.isFinite(frameEffSpeed) && frameEffSpeed > 0
          ? frameEffSpeed * frameDt
          : 0;
      for (loopIndex = 0; loopIndex < STREAKS; loopIndex += 1) {
        streakZ[loopIndex] += frameAdvance;
        for (loopGuard = 0; loopGuard < 8 && streakZ[loopIndex] > RECYCLE_BEHIND; loopGuard += 1) {
          streakZ[loopIndex] -= DEPTH;
        }
        if (streakZ[loopIndex] > RECYCLE_BEHIND) streakZ[loopIndex] = -DEPTH + RECYCLE_BEHIND;
        if (!Number.isFinite(streakZ[loopIndex])) streakZ[loopIndex] = -DEPTH * 0.5;
      }
    }

    material.opacity = OPACITY_BASE + OPACITY_SPAN * frameSpeed01;
    frameTail = TAIL_BASE + TAIL_SPAN * frameSpeed01;

    lines.position.copy(camera.position);
    lines.quaternion.copy(camera.quaternion);

    for (loopIndex = 0; loopIndex < STREAKS; loopIndex += 1) {
      loopX = streakX[loopIndex];
      loopY = streakY[loopIndex];
      loopZA = streakZ[loopIndex];
      loopZB = loopZA + frameTail;
      loopRadius = Math.sqrt(loopX * loopX + loopY * loopY);

      // Keep an empty cone around the view axis so the screen center never flickers.
      loopMin = Math.max(RING_MIN, -loopZA * CORE_SLOPE);
      loopScaleA = loopRadius >= loopMin ? 1 : loopMin / loopRadius;
      loopMin = Math.max(RING_MIN, -loopZB * CORE_SLOPE);
      loopScaleB = loopRadius >= loopMin ? 1 : loopMin / loopRadius;

      loopOffset = loopIndex * 6;
      positionArray[loopOffset] = loopX * loopScaleA;
      positionArray[loopOffset + 1] = loopY * loopScaleA;
      positionArray[loopOffset + 2] = loopZA;
      // Bright head at z, tail extends toward +Z so the head leads.
      positionArray[loopOffset + 3] = loopX * loopScaleB;
      positionArray[loopOffset + 4] = loopY * loopScaleB;
      positionArray[loopOffset + 5] = loopZB;
    }

    positionAttr.needsUpdate = true;
  });

  return <primitive object={lines} />;
}
