"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import ShipModel from "./Ship";
import { mainRunner, stepRunner, restart, crash, collectCoin, collectShield, absorbHit, applyHit, applySlowmo, collectRepair, recordNearMiss, awardBountyBonus, RUNNER_TUNING } from "../game/runner";
import { getStream, advanceStream, resetStream, activeObstacles, isHostile, findById, removeRecord } from "../game/stream";
import { sweepFrame, detectNearMiss, findBonusCoin } from "../game/collision";
import { advanceStages, getStageState } from "../game/stages";
import { loadBest, saveBest } from "../game/score";
import { beginRun, sampleRun, noteShieldAbsorb, noteHullHit, noteSlowmoPickup, noteBountyCompleted, endRun } from "../game/run-stats";
import { isPaused, togglePause } from "../game/pause";
import { getSelectedShip } from "../game/ship-select";
import { evaluateBounties } from "../game/bounties";
import {
  playCrystalSfx,
  playNearMissSfx,
  playShieldBreakSfx,
  playHullHitSfx,
  playSlowmoSfx,
  playRepairSfx,
  playGalaxyWarpSfx,
  playBountyCompleteSfx,
  playGlitchBurstSfx,
} from "../game/sfx";
import {
  consumeHitstop,
  resetFeedback,
  setCursorMode,
  triggerImpact,
} from "../game/feedback";
import type { Runner, RunState, SteerIntent } from "../game/types";

const FOV_BASE = 64;
const FOV_SPREAD = 16;
const FOV_CAP = 86;
const FOV_FLOOR = 60;
const DIVE_KICK_S = 1.5;
const DIVE_FOV = 10;
const CAM_DAMP = 5;
const LOOK_AHEAD = 6;
const CAM_HEIGHT = 2.6;
const CAM_BEHIND = 8;
const PITCH_COEFF = 0.015;
const PITCH_MAX = 0.25;
const SHAKE_AMP = 0.42;
const TRAUMA_DECAY = 0.9;
const AMBIENT_SHAKE = 0.15;

const camTarget = new THREE.Vector3();
const camPosTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(0, CAM_HEIGHT, CAM_BEHIND);
const shipEuler = new THREE.Euler();
const shipQuat = new THREE.Quaternion();
// Dedicated YXZ euler for the ready-state turntable: shipEuler keeps its
// default XYZ order because Euler.set preserves the previous order when the
// order argument is omitted, and the flight pitch/bank math relies on XYZ.
const inspectEuler = new THREE.Euler(0, 0, 0, "YXZ");
const launchFrom = new THREE.Quaternion();
const launchFromPos = new THREE.Vector3();
const shipTargetPos = new THREE.Vector3();
const LAUNCH_S = 0.7;
const INPUT_BUFFER_S = 0.15;
const LOOK_AHEAD_GAIN_X = 0.085;
const LOOK_AHEAD_GAIN_Y = 0.06;
const LOOK_AHEAD_DAMP = 6;
const HOME_NDC_X = 0.38;
const HOME_Y = 1.15;
const HOME_MOBILE_Y = 0.8;
const READY_FWD_LEN = Math.hypot(-CAM_HEIGHT, -LOOK_AHEAD - CAM_BEHIND);
const READY_FWD_Y = -CAM_HEIGHT / READY_FWD_LEN;
const READY_FWD_Z = (-LOOK_AHEAD - CAM_BEHIND) / READY_FWD_LEN;
let inspectYaw = 0;
let inspectPitch = 0;
let dragging = false;
let launchT = LAUNCH_S;

function homeOffsetX(homeY: number, width: number, height: number): number {
  if (width <= 720 || height <= 0) return 0;
  const aspect = width / height;
  const depth = (homeY - CAM_HEIGHT) * READY_FWD_Y + -CAM_BEHIND * READY_FWD_Z;
  const tanHalfFov = Math.tan(((FOV_BASE * Math.PI) / 180) / 2);
  return HOME_NDC_X * depth * tanHalfFov * aspect;
}
const steerScratch: SteerIntent = { dx: 0, dy: 0 };
const motionScratch = {
  shipX0: 0,
  shipY0: 0,
  shipX1: 0,
  shipY1: 0,
  dz: 0,
  distance0: 0,
  distance1: 0,
};
let frameDist0 = 0;
let frameX0 = 0;
let frameY0 = 0;
let sampleAccum = 0;

const TRACKED_KEYS = new Set([
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "KeyR",
  "Space",
  "Enter",
  "Escape",
  "KeyP",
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

function axis(neg: boolean, pos: boolean): -1 | 0 | 1 {
  if (pos && !neg) return 1;
  if (neg && !pos) return -1;
  return 0;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export default function EndlessRig() {
  const lastFovRef = useRef<number | null>(null);
  const keys = useRef<Record<string, boolean>>({});
  const lastStateRef = useRef<RunState | null>(null);
  const lastStateForResetRef = useRef<RunState>("ready");
  const seedCounterRef = useRef(0);
  const traumaRef = useRef(0);
  const shakeTimeRef = useRef(0);
  const launchBufferRef = useRef(0);
  const restartBufferRef = useRef(0);
  const leadXRef = useRef(0);
  const leadYRef = useRef(0);
  const pointerOverCanvasRef = useRef(false);
  const [engineOn, setEngineOn] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const lightRigRef = useRef<THREE.Group>(null);
  const { camera, controls, gl, size } = useThree();

  const getRunner = (): Runner => {
    return mainRunner();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const onActionTarget =
        event.target instanceof HTMLElement &&
        (event.target.tagName === "BUTTON" || event.target.tagName === "A");
      if (
        !onActionTarget &&
        (event.code === "ArrowUp" || event.code === "ArrowDown" || event.code === "Space")
      ) {
        event.preventDefault();
      }
      if (!TRACKED_KEYS.has(event.code)) return;
      if ((event.code === "KeyP" || event.code === "Escape") && !event.repeat) {
        togglePause(getRunner().state === "flying");
      }
      if (event.code === "Space" && !event.repeat && !isPaused()) {
        launchBufferRef.current = INPUT_BUFFER_S;
      }
      if (event.code === "KeyR" && !event.repeat && !isPaused()) {
        restartBufferRef.current = INPUT_BUFFER_S;
        restart(getRunner());
        resetFeedback();
      }
      keys.current[event.code] = true;
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (!TRACKED_KEYS.has(event.code)) return;
      keys.current[event.code] = false;
    };

    const clearKeys = () => {
      const held = keys.current;
      for (const code of Object.keys(held)) held[code] = false;
    };

    const onBlur = () => {
      clearKeys();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return;
      clearKeys();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const canvas = gl.domElement;

    const onPointerDown = (event: PointerEvent) => {
      if (mainRunner().state !== "ready") return;
      dragging = true;
      setCursorMode("orbit-drag");
      canvas.setPointerCapture?.(event.pointerId);
    };

    const onPointerEnter = () => {
      pointerOverCanvasRef.current = true;
      if (mainRunner().state === "ready") {
        setCursorMode(dragging ? "orbit-drag" : "orbit");
      }
    };

    const onPointerLeave = () => {
      pointerOverCanvasRef.current = false;
      if (!dragging) {
        setCursorMode("default");
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      inspectYaw -= event.movementX * 0.008;
      inspectPitch -= event.movementY * 0.008;
    };

    const onPointerUp = () => {
      dragging = false;
      if (mainRunner().state === "ready" && pointerOverCanvasRef.current) {
        setCursorMode("orbit");
      } else {
        setCursorMode("default");
      }
    };

    const onWindowBlur = () => {
      dragging = false;
      pointerOverCanvasRef.current = false;
      setCursorMode("default");
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return;
      dragging = false;
      pointerOverCanvasRef.current = false;
      setCursorMode("default");
    };

    canvas.addEventListener("pointerenter", onPointerEnter);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      canvas.removeEventListener("pointerenter", onPointerEnter);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [gl]);

  // The rig rewrites camera.position, camera.lookAt and controls.target every
  // frame in every state, so OrbitControls has no visible job: its pointer
  // input would only accumulate rotation that the rig overwrites before
  // render. Disabled for all states so it cannot consume or fight the
  // ready-state ship-inspection drag.
  useEffect(() => {
    if (!controls) return;
    (controls as unknown as { enabled: boolean }).enabled = false;
  }, [controls]);

  useEffect(() => {
    // loadBest is monotonic, so a StrictMode double-mount re-hydration is harmless.
    mainRunner().bestScore = loadBest();
  }, []);

  useFrame((_, delta) => {
    const dt = Number.isFinite(delta) && delta > 0 ? Math.min(delta, 0.1) : 0;
    const runner = getRunner();

    if (dt > 0 && !isPaused()) {
      const streamState = getStream();

      launchBufferRef.current = Math.max(0, launchBufferRef.current - dt);
      restartBufferRef.current = Math.max(0, restartBufferRef.current - dt);

      if (runner.state === "ready" && lastStateForResetRef.current !== "ready") {
        resetStream(
          ((Date.now() & 0xffffffff) ^ ((seedCounterRef.current++) * 0x9e3779b1)) >>> 0
        );
        resetFeedback();
        inspectYaw = 0;
        inspectPitch = 0;
        launchT = LAUNCH_S;
      }
      lastStateForResetRef.current = runner.state;

      const shipTrait = getSelectedShip().trait;
      const held = keys.current;
      const startHeld = held.Space || launchBufferRef.current > 0;

      if (runner.state === "crashed" && restartBufferRef.current > 0) {
        restart(runner);
        resetFeedback();
        restartBufferRef.current = 0;
      }

      const simDt = consumeHitstop(dt);

      if (simDt > 0) {
        frameDist0 = runner.distance;
        frameX0 = runner.lateralX;
        frameY0 = runner.lateralY;

        steerScratch.dx = axis(held.KeyA || held.ArrowLeft, held.KeyD || held.ArrowRight);
        steerScratch.dy = axis(held.KeyS || held.ArrowDown, held.KeyW || held.ArrowUp);

        if (runner.state === "flying" && (steerScratch.dx !== 0 || steerScratch.dy !== 0)) {
          setCursorMode("flight-hidden");
        }

        if (runner.state !== "ready" || startHeld) {
          if (runner.state === "ready" && startHeld) {
            launchBufferRef.current = 0;
          }
          stepRunner(runner, simDt, steerScratch, shipTrait.latSpeedMult);
        }

        if (runner.state !== lastStateRef.current) {
          lastStateRef.current = runner.state;
          if (runner.state === "flying") {
            beginRun();
            sampleAccum = 0;
            const launchGroup = groupRef.current;
            if (launchGroup) {
              launchFrom.copy(launchGroup.quaternion);
              launchFromPos.copy(launchGroup.position);
            }
            launchT = 0;
          }
          if (runner.state === "crashed") {
            if (runner.score > runner.bestScore) {
              runner.bestScore = runner.score;
              saveBest(runner.score);
            }
            if (sampleAccum > 0) {
              sampleRun(sampleAccum, activeObstacles(streamState), streamState.activeCount);
              sampleAccum = 0;
            }
            endRun(getStageState().index, runner.coins, runner.distance, runner.shield);
          }
          setEngineOn(runner.state === "flying" || runner.state === "crashed");
        }

        if (runner.state === "flying") {
          sampleAccum += simDt;
          if (sampleAccum >= 0.25) {
            sampleRun(sampleAccum, activeObstacles(streamState), streamState.activeCount);
            const completedBounties = evaluateBounties(runner, getStageState().index);
            for (const b of completedBounties) {
              awardBountyBonus(runner, b.reward, b.title);
              noteBountyCompleted();
              playBountyCompleteSfx();
            }
            sampleAccum = 0;
          }
        }

        if (runner.state === "flying" && frameDist0 !== runner.distance) {
          motionScratch.shipX0 = frameX0;
          motionScratch.shipY0 = frameY0;
          motionScratch.shipX1 = runner.lateralX;
          motionScratch.shipY1 = runner.lateralY;
          motionScratch.dz = runner.distance - frameDist0;
          motionScratch.distance0 = frameDist0;
          motionScratch.distance1 = runner.distance;
          const hit = sweepFrame(
            activeObstacles(streamState),
            motionScratch,
            streamState.activeCount
          );
          if (hit !== null) {
            const rec = findById(streamState, hit.obstacleId);
            if (rec !== null) {
              if (isHostile(rec.kind)) {
                if (runner.iFramesS > 0) {
                  // Invulnerable: the obstacle scrapes past untouched.
                  traumaRef.current = 0.15;
                } else if (absorbHit(runner)) {
                  // Shield absorbed the hit: 60ms hitstop, glitch burst, no crash.
                  traumaRef.current = 0.65;
                  noteShieldAbsorb();
                  playShieldBreakSfx();
                  playGlitchBurstSfx();
                  triggerImpact("shield");
                  removeRecord(streamState, rec.id);
                } else {
                  const outcome = applyHit(runner, shipTrait.iFramesBonusS);
                  if (outcome === "dead") {
                    noteHullHit(rec.kind, true);
                    crash(runner);
                    traumaRef.current = 1;
                    playHullHitSfx();
                    playGlitchBurstSfx();
                    triggerImpact("crash");
                    removeRecord(streamState, rec.id);
                  } else {
                    // Damaged: 60ms hitstop, impact frame, RGB glitch tear.
                    noteHullHit(rec.kind, false);
                    traumaRef.current = 0.85;
                    playHullHitSfx();
                    playGlitchBurstSfx();
                    triggerImpact("hull");
                    removeRecord(streamState, rec.id);
                  }
                }
              } else if (rec.kind === "coin") {
                collectCoin(runner, shipTrait.coinValueBonus);
                playCrystalSfx(runner.combo);
                removeRecord(streamState, rec.id);
              } else if (rec.kind === "shield") {
                collectShield(runner);
                playRepairSfx();
                removeRecord(streamState, rec.id);
              } else if (rec.kind === "slowmo") {
                applySlowmo(runner, shipTrait.slowmoDurationMult);
                noteSlowmoPickup();
                playSlowmoSfx();
                removeRecord(streamState, rec.id);
              } else if (rec.kind === "repair") {
                if (collectRepair(runner)) {
                  playRepairSfx();
                  removeRecord(streamState, rec.id);
                }
              }
            }
          } else {
            if (shipTrait.coinRadiusBonus > 0) {
              const bonusCoin = findBonusCoin(
                activeObstacles(streamState),
                motionScratch,
                streamState.activeCount,
                shipTrait.coinRadiusBonus
              );
              if (bonusCoin !== null) {
                collectCoin(runner, shipTrait.coinValueBonus);
                playCrystalSfx(runner.combo);
                removeRecord(streamState, bonusCoin.id);
              }
            }
            if (runner.iFramesS <= 0) {
              const grazed = detectNearMiss(
                activeObstacles(streamState),
                motionScratch,
                streamState.activeCount
              );
              if (grazed !== null) {
                recordNearMiss(runner, shipTrait.nearMissMult);
                playNearMissSfx();
                triggerImpact("nearmiss");
              }
            }
          }
        }

        advanceStream(streamState, runner);
        const prevStageIndex = getStageState().index;
        advanceStages(runner, simDt);
        if (getStageState().index !== prevStageIndex) {
          playGalaxyWarpSfx();
          triggerImpact("warp");
        }
      }
    }

    const group = groupRef.current;
    if (group) {
      if (runner.state === "ready") {
        const homeY = size.width <= 720 ? HOME_MOBILE_Y : HOME_Y;
        const homeX = homeOffsetX(homeY, size.width, size.height);
        group.position.set(homeX, homeY, 0);
        inspectEuler.set(inspectPitch, inspectYaw, 0, "YXZ");
        shipQuat.setFromEuler(inspectEuler);
        group.quaternion.copy(shipQuat);
      } else {
        const pitch = Math.max(
          -PITCH_MAX,
          Math.min(PITCH_MAX, runner.latVelY * PITCH_COEFF)
        );
        shipEuler.set(pitch, 0, -runner.bank);
        shipQuat.setFromEuler(shipEuler);
        shipTargetPos.set(runner.lateralX, runner.lateralY, 0);
        if (runner.state === "flying" && launchT < LAUNCH_S) {
          launchT += dt;
          const t = 1 - Math.pow(1 - Math.min(launchT / LAUNCH_S, 1), 3);
          group.quaternion.slerpQuaternions(launchFrom, shipQuat, t);
          group.position.lerpVectors(launchFromPos, shipTargetPos, t);
        } else {
          group.quaternion.copy(shipQuat);
          group.position.copy(shipTargetPos);
        }
      }
      lightRigRef.current?.position.copy(group.position);
      // Group-level gate hides the ship on crash only. The i-frame body blink
      // and red hit outline live in Ship.tsx.
      group.visible = runner.state !== "crashed";
    }

    const wantCursor =
      runner.state === "ready" ? (dragging ? "grabbing" : "grab") : "";
    if (gl.domElement.style.cursor !== wantCursor) {
      gl.domElement.style.cursor = wantCursor;
    }

    const leadDamp = 1 - Math.exp(-LOOK_AHEAD_DAMP * dt);
    const targetLeadX = runner.state === "flying" ? runner.latVelX * LOOK_AHEAD_GAIN_X : 0;
    const targetLeadY = runner.state === "flying" ? runner.latVelY * LOOK_AHEAD_GAIN_Y : 0;
    leadXRef.current += (targetLeadX - leadXRef.current) * leadDamp;
    leadYRef.current += (targetLeadY - leadYRef.current) * leadDamp;

    camTarget.set(runner.lateralX + leadXRef.current, runner.lateralY + leadYRef.current, -LOOK_AHEAD);
    camPosTarget.set(runner.lateralX, runner.lateralY + CAM_HEIGHT, CAM_BEHIND);
    camPos.lerp(camPosTarget, 1 - Math.exp(-CAM_DAMP * dt));
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    // Shake after lookAt: aim stays stable, only the camera body jitters in translation.
    if (!isPaused()) {
      shakeTimeRef.current += dt;
      traumaRef.current = Math.max(0, traumaRef.current - TRAUMA_DECAY * dt);
    }
    const effSpeed =
      runner.speed * (runner.slowmoRemainingS > 0 ? RUNNER_TUNING.SLOWMO_FACTOR : 1);
    const shakeS01 = clamp01(effSpeed / RUNNER_TUNING.SPEED_MAX);
    const shakeTrauma = Math.max(traumaRef.current, AMBIENT_SHAKE * shakeS01 * shakeS01);
    const shakeAmp = shakeTrauma * shakeTrauma * SHAKE_AMP;
    const shakeT = shakeTimeRef.current;
    const shakeNX = Math.sin(shakeT * 87.96) * 0.6 + Math.sin(shakeT * 53.4) * 0.4;
    const shakeNY = Math.sin(shakeT * 71.2 + 1.7) * 0.6 + Math.sin(shakeT * 47.1 + 0.9) * 0.4;
    camera.position.x += shakeNX * shakeAmp;
    camera.position.y += shakeNY * shakeAmp;
    if (controls) {
      (controls as unknown as { target: THREE.Vector3 }).target.copy(camTarget);
    }

    const speed01 = clamp01(effSpeed / RUNNER_TUNING.SPEED_MAX);
    let fov = FOV_BASE + FOV_SPREAD * speed01;

    const stageState = getStageState();
    const diveActive =
      stageState.prevIndex !== stageState.index &&
      Number.isFinite(stageState.transitionT) &&
      stageState.transitionT < DIVE_KICK_S;
    if (diveActive) {
      fov += DIVE_FOV * (1 - stageState.transitionT / DIVE_KICK_S);
    }

    const fovMax = diveActive ? FOV_CAP + DIVE_FOV : FOV_CAP;
    fov = Math.max(FOV_FLOOR, Math.min(fovMax, fov));

    const lastFov = lastFovRef.current;
    if (lastFov === null || Math.abs(fov - lastFov) > 0.01) {
      const perspective = camera as THREE.PerspectiveCamera;
      perspective.fov = fov;
      perspective.updateProjectionMatrix();
      lastFovRef.current = fov;
    }
  });

  return (
    <>
      <group ref={lightRigRef}>
        <pointLight position={[2.5, 3.2, 4.5]} intensity={32} distance={18} decay={2} color="#ffffff" />
        <pointLight position={[-3.2, 1.2, 3.0]} intensity={18} distance={16} decay={2} color="#8be9fd" />
        <pointLight position={[0, -2.5, 2.5]} intensity={10} distance={14} decay={2} color="#bd93f9" />
      </group>
      <group ref={groupRef} scale={1.0}>
        <ShipModel active={engineOn} />
      </group>
    </>
  );
}
