"use client";
// Subtle orange edge glow at the corridor limit: the four frame lines brighten
// as the ship presses against the max lateral or vertical border.

import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mainRunner, RUNNER_TUNING } from "../game/runner";

const HALF_W = RUNNER_TUNING.CORRIDOR_HALF_W;
const HALF_H = RUNNER_TUNING.CORRIDOR_HALF_H;
const PRESS_BAND = 0.5;
const Z_NEAR = 4;
const Z_FAR = -30;
const LINE_COUNT = 4;
const VERTEX_COUNT = LINE_COUNT * 2;
const FLOATS_PER_LINE = 6;
// #FF9A4D, the limit-warning orange.
const EDGE_R = 1.0;
const EDGE_G = 0.604;
const EDGE_B = 0.302;

// One longitudinal line per corridor corner, in order: top-right, top-left,
// bottom-left, bottom-right. Each corner bounds one horizontal and one
// vertical border, so it glows when either border is pressed.
const CORNER_X = [HALF_W, -HALF_W, -HALF_W, HALF_W];
const CORNER_Y = [HALF_H, HALF_H, -HALF_H, -HALF_H];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 1);
}

function smooth01(ramp: number): number {
  const p = clamp01(ramp);
  return p * p * (3 - 2 * p);
}

function writeLineColor(
  colors: Float32Array,
  lineIndex: number,
  intensity: number
): void {
  const base = lineIndex * FLOATS_PER_LINE;
  const r = EDGE_R * intensity;
  const g = EDGE_G * intensity;
  const b = EDGE_B * intensity;
  colors[base] = r;
  colors[base + 1] = g;
  colors[base + 2] = b;
  colors[base + 3] = r;
  colors[base + 4] = g;
  colors[base + 5] = b;
}

export default function CorridorEdges() {
  const { lineSegments, colors, colorAttr } = useMemo(() => {
    const positions = new Float32Array(VERTEX_COUNT * 3);
    for (let i = 0; i < LINE_COUNT; i += 1) {
      const base = i * 6;
      positions[base] = CORNER_X[i];
      positions[base + 1] = CORNER_Y[i];
      positions[base + 2] = Z_NEAR;
      positions[base + 3] = CORNER_X[i];
      positions[base + 4] = CORNER_Y[i];
      positions[base + 5] = Z_FAR;
    }
    const colorBuffer = new Float32Array(VERTEX_COUNT * 3);

    const geometry = new THREE.BufferGeometry();
    const positionAttr = new THREE.BufferAttribute(positions, 3);
    positionAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", positionAttr);
    const colorAttribute = new THREE.BufferAttribute(colorBuffer, 3);
    colorAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("color", colorAttribute);

    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.LineSegments(geometry, material);
    mesh.name = "corridor-edges";
    mesh.frustumCulled = false;
    mesh.visible = false;

    return { lineSegments: mesh, colors: colorBuffer, colorAttr: colorAttribute };
  }, []);

  useFrame(() => {
    const runner = mainRunner();
    const flying = runner.state === "flying";
    lineSegments.visible = flying;
    if (!flying) return;

    const rightInt = smooth01(
      (runner.lateralX - (HALF_W - PRESS_BAND)) / PRESS_BAND
    );
    const leftInt = smooth01(
      (-HALF_W + PRESS_BAND - runner.lateralX) / PRESS_BAND
    );
    const topInt = smooth01(
      (runner.lateralY - (HALF_H - PRESS_BAND)) / PRESS_BAND
    );
    const bottomInt = smooth01(
      (-HALF_H + PRESS_BAND - runner.lateralY) / PRESS_BAND
    );

    writeLineColor(colors, 0, Math.max(rightInt, topInt));
    writeLineColor(colors, 1, Math.max(leftInt, topInt));
    writeLineColor(colors, 2, Math.max(leftInt, bottomInt));
    writeLineColor(colors, 3, Math.max(rightInt, bottomInt));
    colorAttr.needsUpdate = true;
  });

  return <primitive object={lineSegments} />;
}
