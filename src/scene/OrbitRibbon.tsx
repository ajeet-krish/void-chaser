"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { physicsToScene } from "../lib/scale";
import { playback } from "./playback";

export default function OrbitRibbon() {
  const objects = useMemo(() => {
    const rows = playback.rows;
    const positions = new Float32Array(rows.length * 3);
    const colors = new Float32Array(rows.length * 3);
    const out = new THREE.Vector3();
    const early = new THREE.Color("#4DE0C0");
    const late = new THREE.Color("#50FA7B");
    const blend = new THREE.Color();
    for (let i = 0; i < rows.length; i++) {
      physicsToScene(rows[i].x, rows[i].y, out);
      positions[i * 3] = out.x;
      positions[i * 3 + 1] = out.y;
      positions[i * 3 + 2] = out.z;
      const t = rows.length > 1 ? i / (rows.length - 1) : 0;
      blend.copy(early).lerp(late, t);
      colors[i * 3] = blend.r;
      colors[i * 3 + 1] = blend.g;
      colors[i * 3 + 2] = blend.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setDrawRange(0, 0);
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false })
    );
    line.frustumCulled = false;
    const ghostGeometry = geometry.clone();
    ghostGeometry.setDrawRange(0, rows.length);
    const ghost = new THREE.Line(
      ghostGeometry,
      new THREE.LineDashedMaterial({ vertexColors: true, transparent: true, opacity: 0.28, dashSize: 3, gapSize: 2.4, depthWrite: false })
    );
    ghost.computeLineDistances();
    ghost.frustumCulled = false;
    return { line, ghost };
  }, [playback.rows]);

  useFrame(() => {
    objects.line.geometry.setDrawRange(0, playback.index() + 1);
  });

  if (playback.rows.length === 0) return null;
  return (
    <>
      <primitive object={objects.ghost} />
      <primitive object={objects.line} />
    </>
  );
}
