"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mainRunner, RUNNER_TUNING } from "../game/runner";
import { getStageState, stageProgress, stageAccent } from "../game/stages";

// Camera-local dust: every frame the group copies the camera transform, so the
// field lives in eye space while the pinned ship lets the world stream past
// it toward +Z. The effect is a field of white streak lines whose tail
// stretches with speed because elongation stands in for motion blur: it grows
// with the distance covered per frame, so idle drift reads as short dashes
// and top speed reads as warp lines.

const STREAKS = 800;
// Half-extent of the cleared disc at the view center: streaks spawn at least
// this far out so the screen middle never flickers.
const MIN_CORE_RADIUS = 5;
const DEPTH = 300;
const CORE_SLOPE = 0.105;
const TAIL_BASE = 1;
const TAIL_SPAN = 10;
const RECYCLE_BEHIND = 4;
const LINE_OPACITY_BASE = 0.04;
const LINE_OPACITY_SPAN = 0.16;
const OPACITY_EPSILON = 0.001;
const LINE_COLOR = "#F2F6FF";
// Warp-dive burst: during the first 1.5s of a stage transition the streaks
// flare brighter and stretch longer, so crossing stages reads as a kick of warp.
const DIVE_KICK_S = 1.5;
const DIVE_OPACITY_BOOST = 0.9;
const DIVE_TAIL_BOOST = 0.6;

const streakX = new Float32Array(STREAKS);
const streakY = new Float32Array(STREAKS);
const streakZ = new Float32Array(STREAKS);
const positionArray = new Float32Array(STREAKS * 6);
const colorArray = new Float32Array(STREAKS * 6);
const dustTargetColor = new THREE.Color();
const dustNextColor = new THREE.Color();

let frameEffSpeed = 0;
let frameSpeed01 = 0;
let frameTail = 0;
let frameDt = 0;
let frameAdvance = 0;
let frameLineOpacity = 0;
let lastLineOpacity = -1;
let frameStagePrev = 0;
let frameStageIndex = 0;
let frameStageProgress = 0;
let frameColorMix = 0;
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
let loopFade = 0;

function frac(value: number): number {
  return value - Math.floor(value);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

// Rectangular slab instead of a golden-angle ring: x spans [-50, 50] and y
// spans [-28, 28], so the field matches the screen's aspect and reads as depth
// cues rather than a tunnel. A tiny cleared core keeps the view center steady.
for (let i = 0; i < STREAKS; i += 1) {
  let x = (frac(i * 0.6180339887) - 0.5) * 100;
  let y = (frac(i * 0.7548776662) - 0.5) * 56;
  const r2 = x * x + y * y;
  if (r2 < MIN_CORE_RADIUS * MIN_CORE_RADIUS) {
    const r = Math.sqrt(r2);
    if (r > 0) {
      const push = MIN_CORE_RADIUS / r;
      x *= push;
      y *= push;
    } else {
      x = MIN_CORE_RADIUS;
    }
  }
  streakX[i] = x;
  streakY[i] = y;
  streakZ[i] = -DEPTH * frac(i * 0.3247179572);
}

export default function DustStreaks() {
  const { camera } = useThree();
  const { group, lineMaterial, positionAttr, colorAttr } = useMemo(() => {
    const lineGeometry = new THREE.BufferGeometry();
    const lineAttribute = new THREE.BufferAttribute(positionArray, 3);
    lineAttribute.setUsage(THREE.DynamicDrawUsage);
    lineGeometry.setAttribute("position", lineAttribute);
    const colorAttribute = new THREE.BufferAttribute(colorArray, 3);
    colorAttribute.setUsage(THREE.DynamicDrawUsage);
    lineGeometry.setAttribute("color", colorAttribute);
    lineGeometry.setDrawRange(0, STREAKS * 2);
    const newLineMaterial = new THREE.LineBasicMaterial({
      color: new THREE.Color(LINE_COLOR),
      vertexColors: true,
      transparent: true,
      opacity: LINE_OPACITY_BASE,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const lineObject = new THREE.LineSegments(lineGeometry, newLineMaterial);
    lineObject.frustumCulled = false;

    const cameraGroup = new THREE.Group();
    cameraGroup.name = "dust-streaks";
    cameraGroup.add(lineObject);
    return {
      group: cameraGroup,
      lineMaterial: newLineMaterial,
      positionAttr: lineAttribute,
      colorAttr: colorAttribute,
    };
  }, []);

  useEffect(() => {
    lastLineOpacity = -1;
  }, []);

  useFrame((_state, delta) => {
    const runner = mainRunner();
    frameEffSpeed =
      runner.speed *
      (runner.slowmoRemainingS > 0 ? RUNNER_TUNING.SLOWMO_FACTOR : 1);
    frameSpeed01 = clamp01(frameEffSpeed / RUNNER_TUNING.SPEED_MAX);
    frameDt = Number.isFinite(delta) && delta > 0 ? Math.min(delta, 0.1) : 0;

    if (frameDt > 0 && runner.state === "flying") {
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

    // Stage state is read once per frame and shared by the dive burst and the
    // tint blend below, so opacity and color agree on the same snapshot.
    const stageState = getStageState();
    frameStagePrev = stageState.prevIndex;
    frameStageIndex = stageState.index;
    const dive =
      frameStagePrev !== frameStageIndex &&
      Number.isFinite(stageState.transitionT) &&
      stageState.transitionT < DIVE_KICK_S
        ? 1 - stageState.transitionT / DIVE_KICK_S
        : 0;

    const baseOpacity = LINE_OPACITY_BASE + LINE_OPACITY_SPAN * frameSpeed01;
    frameLineOpacity = Math.min(
      baseOpacity * (1 + DIVE_OPACITY_BOOST * dive),
      1,
    );
    frameTail =
      (TAIL_BASE + TAIL_SPAN * frameSpeed01) * (1 + DIVE_TAIL_BOOST * dive);

    if (Math.abs(frameLineOpacity - lastLineOpacity) > OPACITY_EPSILON) {
      lineMaterial.opacity = frameLineOpacity;
      lastLineOpacity = frameLineOpacity;
    }

    // Dust tint runs every frame regardless of the opacity throttle: settled
    // stages hold their accent, a transition blends previous toward current,
    // and the material eases toward that target.
    if (frameDt > 0) {
      if (frameStagePrev === frameStageIndex) {
        dustTargetColor.set(stageAccent(frameStageIndex).dust);
      } else {
        frameStageProgress = clamp01(stageProgress());
        dustTargetColor.set(stageAccent(frameStagePrev).dust);
        dustNextColor.set(stageAccent(frameStageIndex).dust);
        dustTargetColor.lerp(dustNextColor, frameStageProgress);
      }
      frameColorMix = 1 - Math.exp(-6 * frameDt);
      lineMaterial.color.lerp(dustTargetColor, frameColorMix);
    }

    group.position.copy(camera.position);
    group.quaternion.copy(camera.quaternion);

    for (loopIndex = 0; loopIndex < STREAKS; loopIndex += 1) {
      loopX = streakX[loopIndex];
      loopY = streakY[loopIndex];
      loopZA = streakZ[loopIndex];
      loopZB = loopZA + frameTail;
      loopRadius = Math.sqrt(loopX * loopX + loopY * loopY);

      // Keep an empty cone around the view axis so the screen center never flickers.
      loopMin = Math.max(MIN_CORE_RADIUS, -loopZA * CORE_SLOPE);
      loopScaleA = loopRadius >= loopMin ? 1 : loopMin / loopRadius;
      loopMin = Math.max(MIN_CORE_RADIUS, -loopZB * CORE_SLOPE);
      loopScaleB = loopRadius >= loopMin ? 1 : loopMin / loopRadius;

      loopOffset = loopIndex * 6;
      positionArray[loopOffset] = loopX * loopScaleA;
      positionArray[loopOffset + 1] = loopY * loopScaleA;
      positionArray[loopOffset + 2] = loopZA;
      // Bright head at z, tail extends toward +Z so the head leads.
      positionArray[loopOffset + 3] = loopX * loopScaleB;
      positionArray[loopOffset + 4] = loopY * loopScaleB;
      positionArray[loopOffset + 5] = loopZB;

      // Depth fade: full brightness within 8 units, zero by 60 units, so far
      // streaks disappear and only near-field dust reads.
      loopFade = -loopZA <= 8 ? 1 : clamp01(1 - (-loopZA - 8) / 52);
      colorArray[loopOffset] = loopFade;
      colorArray[loopOffset + 1] = loopFade;
      colorArray[loopOffset + 2] = loopFade;
      // Tail recedes toward zero brightness.
      colorArray[loopOffset + 3] = loopFade * 0.3;
      colorArray[loopOffset + 4] = loopFade * 0.3;
      colorArray[loopOffset + 5] = loopFade * 0.3;
    }

    positionAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
  });

  return <primitive object={group} />;
}
