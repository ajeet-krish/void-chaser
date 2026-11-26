"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import ShipModel from "./Ship";
import { useGame } from "../game/store";

const forward = new THREE.Vector3();
const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const shipForward = new THREE.Vector3(0, 0, -1);
const camOffset = new THREE.Vector3(0, 2.5, 0);

const TRACKED_KEYS = new Set([
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "Space",
  "ShiftLeft",
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  );
}

export default function FlightRig({
  freeCamera = false,
}: {
  freeCamera?: boolean;
}) {
  const pos = useRef<THREE.Vector3>(new THREE.Vector3(0, 10, 0));
  const yaw = useRef<number>(0);
  const speed = useRef<number>(0);
  const keys = useRef<Record<string, boolean>>({});
  const groupRef = useRef<THREE.Group>(null);
  const wasFreeRef = useRef<boolean>(false);
  const lastTargetRef = useRef<string | null>(null);
  const { camera, controls } = useThree();
  const snapshot = useGame();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (!TRACKED_KEYS.has(event.code)) return;
      keys.current[event.code] = true;
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (!TRACKED_KEYS.has(event.code)) return;
      keys.current[event.code] = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useFrame((_, delta) => {
    if (snapshot.targetId !== lastTargetRef.current) {
      lastTargetRef.current = snapshot.targetId;
      pos.current.set(0, 6, 14);
      speed.current = 0;
      yaw.current = 0;
    }

    const held = keys.current;

    yaw.current += ((held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0)) * 1.6 * delta;

    const targetSpeed = (held.KeyW ? 22 : 0) - (held.KeyS ? 10 : 0);
    speed.current +=
      (targetSpeed - speed.current) * Math.min(1, delta * 3);

    forward.set(
      Math.sin(yaw.current),
      0,
      -Math.cos(yaw.current)
    );

    pos.current.addScaledVector(forward, speed.current * delta);

    const vertical = ((held.Space ? 8 : 0) - (held.ShiftLeft ? 8 : 0)) * delta;
    pos.current.y += vertical;

    const length = pos.current.length();
    if (length > 320) {
      pos.current.setLength(320);
    } else if (length > 0 && length < 2) {
      pos.current.setLength(2);
    }

    const group = groupRef.current;
    if (group) {
      group.position.copy(pos.current);
      group.quaternion.setFromUnitVectors(shipForward, forward);
    }

    if (freeCamera) {
      if (!wasFreeRef.current && controls) {
        (controls as unknown as { target: THREE.Vector3 }).target.set(0, 0, 0);
      }
      wasFreeRef.current = true;
      return;
    }

    wasFreeRef.current = false;

    camTarget.copy(pos.current).addScaledVector(forward, 6);

    if (controls) {
      (controls as unknown as { target: THREE.Vector3 }).target.copy(camTarget);
    }

    camPos
      .copy(pos.current)
      .addScaledVector(forward, -7)
      .add(camOffset);

    camera.position.lerp(camPos, Math.min(1, delta * 4));
    camera.lookAt(camTarget);
  });

  const held = keys.current;
  const moving =
    Math.abs(speed.current) > 0.2 ||
    held.KeyA ||
    held.KeyD ||
    held.Space ||
    held.ShiftLeft;

  return (
    <group ref={groupRef} scale={0.45}>
      <ShipModel active={moving || snapshot.ship.throttle > 0} />
    </group>
  );
}
