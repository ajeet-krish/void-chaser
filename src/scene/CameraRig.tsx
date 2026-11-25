"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { moonScenePosition } from "../lib/scale";
import { playback } from "./playback";

interface Preset { position: THREE.Vector3; target: THREE.Vector3; }

function presetFor(dest: number): Preset {
  if (dest === 1) {
    return { position: new THREE.Vector3(335, 30, -185), target: new THREE.Vector3(317, 0, -217) };
  }
  if (dest === 2 || dest === 3) {
    return { position: new THREE.Vector3(120, 90, 170), target: new THREE.Vector3(60, 0, -40) };
  }
  return { position: new THREE.Vector3(16, 10, 22), target: new THREE.Vector3(0, 0, 0) };
}

export default function CameraRig({ dest }: { dest: number }) {
  const { camera, controls } = useThree();
  const goal = useRef<Preset>(presetFor(dest));
  const transitioning = useRef(false);

  useEffect(() => {
    goal.current = presetFor(dest);
    transitioning.current = true;
  }, [dest]);

  useFrame(() => {
    if (!transitioning.current) return;
    if (dest === 1 && playback.rows.length > 0) {
      const t = playback.sample().t;
      moonScenePosition(t, goal.current.target);
      goal.current.position.copy(goal.current.target).add(new THREE.Vector3(18, 12, 32));
    }
    camera.position.lerp(goal.current.position, 0.06);
    const c = controls as unknown as { target?: THREE.Vector3; update?: () => void } | null;
    if (c && c.target) {
      c.target.lerp(goal.current.target, 0.06);
      if (c.update) c.update();
    } else {
      camera.lookAt(goal.current.target);
    }
    if (camera.position.distanceTo(goal.current.position) < 0.4) transitioning.current = false;
  });

  return null;
}
