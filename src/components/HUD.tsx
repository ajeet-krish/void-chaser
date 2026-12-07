"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { LeaderboardEntry, RunnerSnapshot } from "../game/types";
import { mainRunner, restart, RUNNER_TUNING, snapshotOf } from "../game/runner";
import { cycleShip, shipSnapshot, subscribeShip } from "../game/ship-select";
import { currentStage, getStageState } from "../game/stages";
import { lastRun } from "../game/run-stats";
import { fetchGlobalBoard, loadBoard, submitGlobalScore } from "../game/leaderboard";
import { scoreFor } from "../game/score";
import { playUiClickSfx, playUiHoverSfx } from "../game/sfx";

const TICK_COUNT = 12;
const PIP_COUNT = 10;
const BANNER_MS = 3000;

const STYLES = `
.hud-layer {
  --hud-void: #050812;
  --hud-steel: #8a94a6;
  --hud-cyan: #59e0ff;
  --hud-gold: #ffd84d;
  --hud-alert: #ff3b5c;
  --hud-violet: #b06aff;
  --hud-amber: #ffb43c;
  --hud-white: #f2f6ff;
  --hud-line: rgba(89, 224, 255, 0.28);
  --hud-line-soft: rgba(89, 224, 255, 0.16);
  --hud-line-faint: rgba(138, 148, 166, 0.24);
  position: absolute;
  inset: 0;
  z-index: 5;
  overflow: hidden;
  pointer-events: none;
  color: var(--hud-white);
  font-family: var(--font-mono);
}

.hud-micro {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--hud-steel);
}

.hud-score {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 22px 10px;
  background-color: rgba(6, 11, 22, 0.72);
  background-image: var(--vc-frame-ticks), var(--vc-dither-bg);
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat;
  border: 1px solid var(--hud-line-soft);
  border-radius: 2px;
}

.hud-score-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hud-sector-tag {
  padding: 1px 6px;
  background: rgba(89, 224, 255, 0.1);
  border: 1px solid rgba(89, 224, 255, 0.28);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--hud-cyan);
}

.hud-score-value {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 42px;
  line-height: 1.04;
  letter-spacing: 0.04em;
  color: var(--hud-white);
  text-shadow: 0 0 18px rgba(89, 224, 255, 0.34);
  font-variant-numeric: tabular-nums;
}

.hud-rule {
  width: 210px;
  height: 1px;
  margin-top: 6px;
  background: linear-gradient(90deg, transparent, var(--hud-cyan), transparent);
  opacity: 0.55;
}

.hud-slowmo-slot {
  width: 210px;
  height: 3px;
  margin-top: 5px;
  background: rgba(176, 106, 255, 0.12);
  overflow: hidden;
  opacity: 0;
  transition: opacity 140ms ease;
}

.hud-slowmo-slot.is-active {
  opacity: 1;
}

.hud-slowmo-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #8b4dff, var(--hud-violet));
  box-shadow: 0 0 8px rgba(176, 106, 255, 0.7);
}

.hud-distance {
  margin-top: 5px;
  font-size: 11.5px;
  letter-spacing: 0.1em;
  color: #cfe0f5;
  font-variant-numeric: tabular-nums;
}

.hud-best {
  position: absolute;
  top: 16px;
  right: 20px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.hud-best-value {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 17px;
  line-height: 1;
  color: var(--hud-white);
  font-variant-numeric: tabular-nums;
}

.hud-coins {
  position: absolute;
  top: 16px;
  left: 20px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.hud-coins-row {
  display: flex;
  align-items: center;
  gap: 9px;
}

.hud-pips {
  display: flex;
  gap: 4px;
}

.hud-pip {
  width: 7px;
  height: 7px;
  transform: rotate(45deg);
  box-sizing: border-box;
  border: 1px solid rgba(138, 148, 166, 0.42);
  transition: background 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}

.hud-pip.is-decade {
  border-color: rgba(255, 216, 77, 0.52);
}

.hud-pip.is-filled {
  background: var(--hud-gold);
  border-color: var(--hud-gold);
  box-shadow: 0 0 6px rgba(255, 216, 77, 0.65);
}

.hud-coins-count {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 17px;
  line-height: 1;
  color: var(--hud-gold);
  font-variant-numeric: tabular-nums;
}

.hud-shield {
  display: flex;
  align-items: center;
  gap: 9px;
}

.hud-shield-swatch {
  width: 12px;
  height: 12px;
  box-sizing: border-box;
  border: 2px solid rgba(138, 144, 166, 0.4);
  clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
  background: transparent;
  transition: border-color 160ms ease, box-shadow 160ms ease, background 160ms ease;
}

.hud-shield.is-live .hud-shield-swatch {
  border-color: #bfe8ff;
  background: rgba(89, 224, 255, 0.35);
  box-shadow: 0 0 10px rgba(89, 224, 255, 0.85);
}

.hud-shield-label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #8a90a6;
}

.hud-shield.is-live .hud-shield-label {
  color: #bfe8ff;
}

.hud-ladder {
  position: absolute;
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.hud-ticks {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}

.hud-tick {
  width: 14px;
  height: 3px;
  background: var(--hud-line-faint);
  clip-path: polygon(2px 0, 100% 0, 100% 100%, 0 100%);
  transition: background 100ms ease, width 100ms ease;
}

.hud-tick.is-lit {
  width: 18px;
  background: var(--hud-cyan);
  box-shadow: 0 0 6px rgba(89, 224, 255, 0.55);
}

.hud-tick.is-lit.is-warn {
  background: var(--hud-amber);
  box-shadow: 0 0 6px rgba(255, 180, 60, 0.6);
}

.hud-tick.is-lit.is-peak {
  background: var(--hud-alert);
  box-shadow: 0 0 8px rgba(255, 59, 92, 0.7);
}

.hud-speed {
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--hud-cyan);
  font-variant-numeric: tabular-nums;
}

.hud-hull {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.hud-hull-label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--hud-steel);
}

.hud-hull-pips {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.hud-hull-pip {
  width: 28px;
  height: 11px;
  clip-path: polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%);
  background: var(--hud-line-faint);
  transition: background 150ms ease, box-shadow 150ms ease;
}

.hud-hull-pip.is-filled {
  background: var(--hud-cyan);
  box-shadow: 0 0 8px rgba(89, 224, 255, 0.45);
}

.hud-hull-pip.is-filled.is-critical {
  background: var(--hud-alert);
  box-shadow: 0 0 12px rgba(255, 59, 92, 0.75);
  animation: hud-hull-pulse 0.8s ease-in-out infinite;
}

@keyframes hud-hull-pulse {
  0%, 100% { opacity: 0.65; }
  50% { opacity: 1; }
}

.hud-title {
  position: absolute;
  left: clamp(24px, 6vw, 84px);
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  text-align: left;
  max-width: min(440px, calc(100vw - 48px));
}

.hud-title-name {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: clamp(28px, 6.2vw, 66px);
  line-height: 0.96;
  letter-spacing: 0.08em;
  white-space: nowrap;
  color: var(--hud-white);
  text-shadow:
    -2px 0 0 rgba(255, 59, 92, 0.28),
    2px 0 0 rgba(89, 224, 255, 0.42),
    0 0 36px rgba(89, 224, 255, 0.22);
}

.hud-title-board {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  width: min(310px, 100%);
  padding: 10px 12px;
  background-color: rgba(6, 11, 22, 0.78);
  background-image: var(--vc-frame-ticks), var(--vc-dither-bg);
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat;
  border: 1px solid var(--hud-line-soft);
  border-radius: 2px;
}

.hud-ship-picker {
  position: absolute;
  left: 69%;
  top: 63%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
  white-space: nowrap;
}

.hud-ship-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hud-ship-name {
  font-family: var(--font-display);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--hud-white);
  min-width: 148px;
}

.hud-layer .hud-ship-step {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 36px;
  min-height: 36px;
  padding: 0;
  background: rgba(6, 11, 22, 0.8);
  border: 1px solid rgba(89, 224, 255, 0.28);
  border-radius: 2px;
  color: var(--hud-cyan);
  cursor: pointer;
  transition:
    background 140ms var(--vc-ease-snap),
    border-color 140ms var(--vc-ease-snap),
    transform 100ms var(--vc-ease-snap),
    box-shadow 140ms var(--vc-ease-snap);
}

.hud-layer .hud-ship-step:hover {
  background: rgba(89, 224, 255, 0.16);
  border-color: var(--hud-cyan);
  box-shadow: 0 0 12px rgba(89, 224, 255, 0.24);
}

.hud-layer .hud-ship-step:active {
  transform: scale(0.95);
}

.hud-layer .hud-ship-step:focus-visible {
  outline: 2px solid var(--hud-cyan);
  outline-offset: 3px;
}

.hud-controls {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 18px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  font-size: 10.5px;
  letter-spacing: 0.12em;
  color: var(--hud-steel);
}

.hud-card-stage {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  pointer-events: none;
}

.hud-card {
  box-sizing: border-box;
  width: min(410px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 18px 20px;
  background-color: rgba(6, 11, 22, 0.9);
  background-image: var(--vc-frame-ticks), var(--vc-dither-bg);
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat;
  backdrop-filter: blur(16px);
  border: 1px solid var(--hud-line);
  border-radius: 2px;
  box-shadow:
    0 24px 64px rgba(0, 0, 0, 0.72),
    0 0 28px rgba(89, 224, 255, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 13px;
  text-align: center;
  pointer-events: auto;
  animation: vc-modal-in 200ms var(--vc-ease-snap);
}

.hud-card-kicker {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--hud-alert);
}

.hud-card-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: clamp(22px, 6vw, 30px);
  line-height: 1.05;
  letter-spacing: 0.14em;
  color: var(--hud-white);
  text-shadow: 0 0 18px rgba(89, 224, 255, 0.28);
}

.hud-newbest {
  padding: 4px 14px;
  background: rgba(255, 216, 77, 0.12);
  border: 1px solid var(--hud-gold);
  border-radius: 2px;
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: var(--hud-gold);
  box-shadow: 0 0 14px rgba(255, 216, 77, 0.25);
}

.hud-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  width: 100%;
}

.hud-stat {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 6px 9px;
  background: rgba(3, 6, 14, 0.72);
  border: 1px solid rgba(89, 224, 255, 0.14);
}

.hud-stat-label {
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--hud-steel);
}

.hud-stat-value {
  font-family: var(--font-display);
  font-size: 14px;
  font-weight: 700;
  color: var(--hud-white);
  font-variant-numeric: tabular-nums;
}

.hud-layer .hud-cta {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 18px;
  background: rgba(89, 224, 255, 0.1);
  border: 1px solid rgba(89, 224, 255, 0.36);
  border-left: 3px solid var(--hud-cyan);
  border-radius: 2px;
  color: var(--hud-white);
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  box-shadow: 0 0 16px rgba(89, 224, 255, 0.14);
  transition:
    background 140ms var(--vc-ease-snap),
    border-color 140ms var(--vc-ease-snap),
    box-shadow 140ms var(--vc-ease-snap),
    transform 100ms var(--vc-ease-snap),
    color 140ms ease;
}

.hud-layer .hud-cta:hover {
  background: rgba(89, 224, 255, 0.22);
  border-color: var(--hud-cyan);
  color: var(--hud-cyan);
  box-shadow: 0 0 22px rgba(89, 224, 255, 0.28);
}

.hud-layer .hud-cta:active {
  transform: scale(0.98);
}

.hud-layer .hud-cta:focus-visible {
  outline: 2px solid var(--hud-cyan);
  outline-offset: 3px;
}

.hud-hint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--hud-steel);
}

.hud-board {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding-top: 6px;
  border-top: 1px solid rgba(89, 224, 255, 0.14);
}

.hud-board-head {
  margin: 0;
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--hud-steel);
}

.hud-board-form {
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 8px;
  width: 100%;
}

.hud-board-input {
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 40px;
  padding: 0 10px;
  background: rgba(3, 6, 14, 0.86);
  border: 1px solid var(--hud-line);
  border-radius: 2px;
  color: var(--hud-white);
  font-family: var(--font-mono);
  font-size: 12.5px;
  letter-spacing: 0.14em;
  text-align: center;
  text-transform: uppercase;
  caret-color: var(--hud-cyan);
}

.hud-board-input::placeholder {
  color: var(--hud-steel);
  opacity: 0.75;
}

.hud-board-input:focus-visible {
  outline: none;
  border-color: var(--hud-cyan);
  box-shadow: 0 0 12px rgba(89, 224, 255, 0.25);
}

.hud-layer .hud-board-save {
  min-height: 40px;
  padding: 0 14px;
  background: rgba(89, 224, 255, 0.1);
  border: 1px solid rgba(89, 224, 255, 0.35);
  border-left: 3px solid var(--hud-cyan);
  border-radius: 2px;
  color: var(--hud-cyan);
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 140ms ease, transform 100ms var(--vc-ease-snap);
}

.hud-layer .hud-board-save:hover:not(:disabled) {
  background: rgba(89, 224, 255, 0.22);
}

.hud-layer .hud-board-save:active:not(:disabled) {
  transform: scale(0.98);
}

.hud-layer .hud-board-save:focus-visible {
  outline: 2px solid var(--hud-cyan);
  outline-offset: 3px;
}

.hud-layer .hud-board-save:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.hud-board-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  max-height: 152px;
  overflow-y: auto;
}

.hud-board-row {
  display: grid;
  grid-template-columns: 2.5ch 1fr auto;
  gap: 10px;
  align-items: baseline;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--hud-white);
  text-align: left;
}

.hud-board-rank {
  color: var(--hud-steel);
  text-align: right;
}

.hud-board-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  text-transform: uppercase;
}

.hud-board-score {
  text-align: right;
  font-family: var(--font-display);
  font-weight: 600;
}

.hud-board-row.is-saved {
  color: var(--hud-cyan);
}

.hud-board-row.is-saved .hud-board-rank {
  color: var(--hud-cyan);
}

.hud-stage-banner {
  position: absolute;
  top: 104px;
  left: 0;
  right: 0;
  text-align: center;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 22px;
  line-height: 1.2;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--hud-white);
  text-shadow:
    -2px 0 0 rgba(176, 106, 255, 0.45),
    2px 0 0 rgba(89, 224, 255, 0.55),
    0 0 30px rgba(89, 224, 255, 0.35);
  animation: hud-banner-cycle 3s var(--vc-ease-snap) both;
}

@keyframes hud-banner-cycle {
  0% { opacity: 0; transform: translateY(-10px) scale(0.96); }
  12% { opacity: 1; transform: translateY(0) scale(1); }
  84% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(0) scale(1); }
}

.hud-flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(89, 224, 255, 0.36) 0%, rgba(176, 106, 255, 0.14) 45%, rgba(255, 255, 255, 0) 72%);
  animation: hud-flash-cycle 0.6s ease-out forwards;
}

.hud-combo {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 2px;
  opacity: 0;
  transition: opacity 120ms ease;
}

.hud-combo.is-active {
  opacity: 1;
}

.hud-combo-label {
  font-family: var(--font-display);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--hud-gold);
}

.hud-combo-bar {
  width: 104px;
  height: 3px;
  background: rgba(255, 216, 77, 0.2);
  overflow: hidden;
}

.hud-combo-fill {
  height: 100%;
  width: 0%;
  background: var(--hud-gold);
  box-shadow: 0 0 8px rgba(255, 216, 77, 0.65);
}

.hud-callout {
  position: absolute;
  top: 122px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 14px;
  background: rgba(6, 11, 22, 0.86);
  border: 1px solid rgba(89, 224, 255, 0.55);
  border-radius: 2px;
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--hud-cyan);
  text-shadow: 0 0 10px rgba(89, 224, 255, 0.55);
  animation: hud-callout-pop 1.35s var(--vc-ease-snap) both;
}

.hud-callout[data-kind="nearmiss"] {
  border-color: rgba(255, 180, 60, 0.72);
  color: var(--hud-amber);
  text-shadow: 0 0 10px rgba(255, 180, 60, 0.5);
}

.hud-callout[data-kind="combo"] {
  border-color: rgba(255, 216, 77, 0.72);
  color: var(--hud-gold);
}

.hud-callout[data-kind="bounty"] {
  border-color: rgba(80, 250, 123, 0.72);
  color: #50fa7b;
}

@keyframes hud-callout-pop {
  0% { opacity: 0; transform: translate(-50%, 8px) scale(0.95); }
  15% { opacity: 1; transform: translate(-50%, 0) scale(1); }
  80% { opacity: 1; transform: translate(-50%, -2px) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -10px) scale(0.98); }
}

.hud-ship-trait {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 7px 14px;
  background-color: rgba(6, 11, 22, 0.8);
  background-image: var(--vc-frame-ticks), var(--vc-dither-bg);
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat;
  border: 1px solid rgba(89, 224, 255, 0.24);
  border-radius: 2px;
}

.hud-ship-trait-name {
  font-family: var(--font-display);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--hud-cyan);
}

.hud-ship-trait-desc {
  font-size: 10.5px;
  letter-spacing: 0.04em;
  color: #cfe0f5;
}

.hud-board-source {
  margin-left: 8px;
  padding: 1px 5px;
  border: 1px solid rgba(89, 224, 255, 0.28);
  font-size: 9px;
  letter-spacing: 0.14em;
  color: var(--hud-cyan);
}

.hud-card-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

.hud-debrief-btn {
  pointer-events: auto;
  min-height: 44px;
  padding: 0 14px;
  background: rgba(89, 224, 255, 0.07);
  border: 1px solid rgba(89, 224, 255, 0.28);
  border-left: 3px solid var(--hud-cyan);
  border-radius: 2px;
  color: var(--hud-cyan);
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease, transform 100ms var(--vc-ease-snap);
}

.hud-debrief-btn:hover {
  background: rgba(89, 224, 255, 0.18);
  border-color: var(--hud-cyan);
}

.hud-debrief-btn:active {
  transform: scale(0.98);
}

@keyframes hud-flash-cycle {
  from { opacity: 1; }
  to { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .hud-stage-banner { animation: none; opacity: 1; }
  .hud-flash { animation: none; opacity: 0; }
  .hud-hull-pip.is-filled.is-critical { animation: none; }
}

@media (max-width: 720px) {
  .hud-stage-banner { font-size: 16px; letter-spacing: 0.1em; }
  .hud-score { top: 10px; padding: 6px 14px 8px; }
  .hud-score-value { font-size: 30px; }
  .hud-rule, .hud-slowmo-slot { width: 150px; }
  .hud-coins, .hud-best { top: 12px; gap: 5px; }
  .hud-coins { left: 12px; }
  .hud-best { right: 12px; }
  .hud-ladder { right: 12px; top: auto; bottom: 14px; transform: none; }
  .hud-hull { left: 12px; top: auto; bottom: 14px; transform: none; }
  .hud-title { left: 6vw; }
  .hud-ship-picker { left: 50%; right: auto; top: auto; bottom: 72px; transform: translateX(-50%); }
  .hud-ship-picker .hud-micro { display: none; }
  .hud-controls { display: none; }
  .hud-pips { gap: 3px; }
  .hud-pip { width: 5px; height: 5px; }
  .hud-card { gap: 10px; padding: 14px; }
  .hud-stat { gap: 4px; }
  .hud-board-row { gap: 8px; }
}
`;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function groupThin(value: number): string {
  const rounded = Number.isFinite(value) ? Math.round(value) : 0;
  const negative = rounded < 0;
  const digits = Math.abs(rounded).toString();
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += "\u2009";
    out += digits.charAt(i);
  }
  return (negative ? "-" : "") + out;
}

function whole(value: number): number {
  return Number.isFinite(value) ? Math.round(value) : 0;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function clampHull(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(RUNNER_TUNING.HP_MAX, value));
}

function pipClass(index: number, filled: number): string {
  if (index < filled) return "hud-pip is-filled";
  if (index === PIP_COUNT - 1) return "hud-pip is-decade";
  return "hud-pip";
}

function tickClass(level: number, litCount: number): string {
  if (level >= litCount) return "hud-tick";
  if (level >= TICK_COUNT - 2) return "hud-tick is-lit is-peak";
  if (level >= TICK_COUNT - 5) return "hud-tick is-lit is-warn";
  return "hud-tick is-lit";
}

export default function HUD() {
  const [live, setLive] = useState<RunnerSnapshot>(() => snapshotOf(mainRunner()));
  const [sectorName, setSectorName] = useState(() => currentStage().name);
  const [banner, setBanner] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const [callout, setCallout] = useState<{ id: number; text: string; kind: string } | null>(null);
  const [board, setBoard] = useState<LeaderboardEntry[]>(() => loadBoard());
  const [boardSource, setBoardSource] = useState<"global" | "local">("local");
  const [submittingScore, setSubmittingScore] = useState(false);
  const [savedRank, setSavedRank] = useState<number | null>(null);
  const [savedSubmitted, setSavedSubmitted] = useState(false);
  const [pilotName, setPilotName] = useState("");
  const ship = useSyncExternalStore(subscribeShip, shipSnapshot, shipSnapshot);

  // High-frequency DOM refs updated directly on rAF for zero 100ms telemetry lag.
  const scoreValRef = useRef<HTMLDivElement>(null);
  const distanceValRef = useRef<HTMLDivElement>(null);
  const speedValRef = useRef<HTMLDivElement>(null);
  const slowmoSlotRef = useRef<HTMLDivElement>(null);
  const slowmoFillRef = useRef<HTMLDivElement>(null);
  const comboWrapRef = useRef<HTMLDivElement>(null);
  const comboLabelRef = useRef<HTMLDivElement>(null);
  const comboFillRef = useRef<HTMLDivElement>(null);
  const coinsCountRef = useRef<HTMLDivElement>(null);
  const shieldWrapRef = useRef<HTMLDivElement>(null);
  const coinsPipsRef = useRef<Array<HTMLDivElement | null>>([]);
  const speedTicksRef = useRef<Array<HTMLDivElement | null>>([]);
  const hullPipsRef = useRef<Array<HTMLDivElement | null>>([]);

  const lastStageIndexRef = useRef(getStageState().index);
  const lastCalloutIdRef = useRef(0);
  const lastRunStateRef = useRef(live.state);
  const lastBestRef = useRef(live.bestScore);
  const submitSeqRef = useRef(0);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calloutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startKeyupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    fetchGlobalBoard().then((res) => {
      if (!active) return;
      setBoard(res.entries);
      setBoardSource(res.source);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let frameId = 0;

    const poll = (): void => {
      frameId = requestAnimationFrame(poll);
      const r = mainRunner();

      // Update high-frequency telemetry DOM refs directly every frame.
      if (scoreValRef.current) {
        scoreValRef.current.textContent = groupThin(r.score);
      }
      if (distanceValRef.current) {
        distanceValRef.current.textContent = `${groupThin(r.distance * RUNNER_TUNING.UNITS_PER_KM)} km`;
      }
      if (speedValRef.current) {
        speedValRef.current.textContent = String(whole(r.speed));
      }
      if (slowmoSlotRef.current && slowmoFillRef.current) {
        const active = r.slowmoRemainingS > 0;
        slowmoSlotRef.current.classList.toggle("is-active", active);
        const pct = clamp01(r.slowmoRemainingS / RUNNER_TUNING.SLOWMO_DURATION_S) * 100;
        slowmoFillRef.current.style.width = `${pct}%`;
      }
      if (comboWrapRef.current && comboLabelRef.current && comboFillRef.current) {
        const comboActive = r.state === "flying" && r.combo > 0;
        comboWrapRef.current.classList.toggle("is-active", comboActive);
        if (comboActive) {
          comboLabelRef.current.textContent =
            r.comboMultiplier > 1 ? `COMBO x${r.comboMultiplier} (${r.combo})` : `STREAK ${r.combo}`;
          comboFillRef.current.style.width = `${clamp01(r.comboTimerS / RUNNER_TUNING.COMBO_WINDOW_S) * 100}%`;
        }
      }
      if (coinsCountRef.current) {
        coinsCountRef.current.textContent = String(whole(r.coins));
      }
      if (shieldWrapRef.current) {
        shieldWrapRef.current.classList.toggle("is-live", r.shield);
      }
      const filledPips = whole(r.coins) % PIP_COUNT;
      for (let i = 0; i < PIP_COUNT; i += 1) {
        const el = coinsPipsRef.current[i];
        if (el) el.className = pipClass(i, filledPips);
      }
      const litTicks = Math.round(clamp01(r.speed / RUNNER_TUNING.SPEED_MAX) * TICK_COUNT);
      for (let row = 0; row < TICK_COUNT; row += 1) {
        const el = speedTicksRef.current[row];
        if (el) el.className = tickClass(TICK_COUNT - 1 - row, litTicks);
      }
      const hull = clampHull(r.hp);
      const critical = hull === 1;
      for (let i = 0; i < RUNNER_TUNING.HP_MAX; i += 1) {
        const el = hullPipsRef.current[i];
        if (el) {
          const filled = i < hull;
          el.className = `hud-hull-pip${filled ? (critical ? " is-filled is-critical" : " is-filled") : ""}`;
        }
      }

      // Sync React state only on structural transitions.
      if (r.state !== lastRunStateRef.current || r.bestScore !== lastBestRef.current) {
        const stateChanged = r.state !== lastRunStateRef.current;
        lastRunStateRef.current = r.state;
        lastBestRef.current = r.bestScore;
        setLive(snapshotOf(r));
        if (stateChanged && r.state === "ready") {
          fetchGlobalBoard().then((res) => {
            setBoard(res.entries);
            setBoardSource(res.source);
          });
        }
      }

      if (r.lastCalloutId > lastCalloutIdRef.current && r.lastCalloutText.length > 0) {
        lastCalloutIdRef.current = r.lastCalloutId;
        setCallout({ id: r.lastCalloutId, text: r.lastCalloutText, kind: r.lastCalloutKind });
        if (calloutTimerRef.current !== null) clearTimeout(calloutTimerRef.current);
        calloutTimerRef.current = setTimeout(() => {
          calloutTimerRef.current = null;
          setCallout(null);
        }, 1350);
      }

      const stageIndex = getStageState().index;
      if (stageIndex !== lastStageIndexRef.current) {
        lastStageIndexRef.current = stageIndex;
        const nextName = currentStage().name;
        setSectorName(nextName);
        setBanner(nextName);
        setFlash((n) => n + 1);
        if (bannerTimerRef.current !== null) clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = setTimeout(() => {
          bannerTimerRef.current = null;
          setBanner(null);
        }, BANNER_MS);
      }
    };

    frameId = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(frameId);
      if (bannerTimerRef.current !== null) {
        clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      if (calloutTimerRef.current !== null) {
        clearTimeout(calloutTimerRef.current);
        calloutTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (startKeyupTimerRef.current !== null) {
        clearTimeout(startKeyupTimerRef.current);
        startKeyupTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target)) return;
      if (event.repeat) return;
      if (mainRunner().state !== "ready") return;
      if (event.code === "KeyA" || event.code === "ArrowLeft") {
        event.preventDefault();
        playUiClickSfx();
        cycleShip(-1);
      } else if (event.code === "KeyD" || event.code === "ArrowRight") {
        event.preventDefault();
        playUiClickSfx();
        cycleShip(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const relaunch = (): void => {
    playUiClickSfx();
    const runner = mainRunner();
    restart(runner);
    setLive(snapshotOf(runner));
  };

  const startFlight = (): void => {
    playUiClickSfx();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    if (startKeyupTimerRef.current !== null) clearTimeout(startKeyupTimerRef.current);
    startKeyupTimerRef.current = setTimeout(() => {
      startKeyupTimerRef.current = null;
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space" }));
    }, 150);
  };

  const distanceKm = groupThin(live.distance * RUNNER_TUNING.UNITS_PER_KM);
  const newBest = live.score > 0 && live.score >= live.bestScore;
  const stageIndex = getStageState().index;

  if (live.state !== "crashed" && (savedRank !== null || savedSubmitted)) {
    setSavedRank(null);
    setSavedSubmitted(false);
  }

  const stats = lastRun();
  const runScore = stats !== null ? scoreFor(stats.distance, stats.coins, stats.bonusScore ?? 0) : live.score;
  const timeText = stats !== null ? `${stats.timeS.toFixed(1)} s` : "0.0 s";
  const topSpeed = stats !== null ? Math.round(stats.topSpeed) : whole(live.speed);
  const previewBoard = live.state === "ready" ? board.slice(0, 5) : [];
  const qualifies = board.length < 10 || runScore > board[9].score;

  const submitScore = async (): Promise<void> => {
    const trimmed = pilotName.trim();
    if (trimmed.length === 0 || submittingScore) return;
    playUiClickSfx();

    // Linearizable optimistic insertion: track sequence id so stale responses cannot overwrite newer state.
    const seq = ++submitSeqRef.current;
    const optimisticId = `optimistic-${seq}-${Date.now()}`;
    const optimisticEntry: LeaderboardEntry = {
      id: optimisticId,
      name: trimmed,
      score: Math.floor(runScore),
      shipId: ship.id,
      galaxy: currentStage().name,
      date: new Date().toISOString(),
    };
    const optimisticRows = [...board, optimisticEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    const optimisticRank = optimisticRows.findIndex((row) => row.id === optimisticId);

    setBoard(optimisticRows);
    setSavedRank(optimisticRank >= 0 ? optimisticRank + 1 : null);
    setSavedSubmitted(true);
    setSubmittingScore(true);

    try {
      const result = await submitGlobalScore({
        name: trimmed,
        score: runScore,
        shipId: ship.id,
        galaxy: currentStage().name,
      });
      if (seq !== submitSeqRef.current || mainRunner().state !== "crashed") {
        return;
      }
      setBoard(result.entries);
      setBoardSource(result.source);
      setSavedRank(result.rank);
    } finally {
      if (seq === submitSeqRef.current) {
        setSubmittingScore(false);
      }
    }
  };

  const openDebriefConsole = (): void => {
    playUiClickSfx();
    window.dispatchEvent(new CustomEvent("voidchaser:open-console"));
  };

  return (
    <div className="hud-layer">
      <style>{STYLES}</style>

      <div className="hud-score">
        <div className="hud-score-head">
          <div className="hud-micro">SCORE</div>
          <span className="hud-sector-tag">{sectorName}</span>
        </div>
        <div ref={scoreValRef} className="hud-score-value">{groupThin(live.score)}</div>
        <div className="hud-rule" aria-hidden="true" />
        <div ref={slowmoSlotRef} className="hud-slowmo-slot" aria-hidden="true">
          <div ref={slowmoFillRef} className="hud-slowmo-fill" />
        </div>
        <div ref={distanceValRef} className="hud-distance">{`${distanceKm} km`}</div>
      </div>

      <div className="hud-best">
        <div className="hud-micro">BEST</div>
        <div className="hud-best-value">{groupThin(live.bestScore)}</div>
      </div>

      <div className="hud-coins">
        <div className="hud-micro">CRYSTALS</div>
        <div className="hud-coins-row">
          <div className="hud-pips" aria-hidden="true">
            {Array.from({ length: PIP_COUNT }, (_, index) => (
              <div
                key={index}
                ref={(el) => { coinsPipsRef.current[index] = el; }}
                className={pipClass(index, whole(live.coins) % PIP_COUNT)}
              />
            ))}
          </div>
          <div ref={coinsCountRef} className="hud-coins-count">{whole(live.coins)}</div>
        </div>
        <div ref={shieldWrapRef} className={`hud-shield${live.shield ? " is-live" : ""}`}>
          <span className="hud-shield-swatch" aria-hidden="true" />
          <span className="hud-shield-label">SHIELD</span>
        </div>
      </div>

      <div ref={comboWrapRef} className="hud-combo" style={{ position: "absolute", top: 76, left: 20 }}>
        <div ref={comboLabelRef} className="hud-combo-label">STREAK 0</div>
        <div className="hud-combo-bar" aria-hidden="true">
          <div ref={comboFillRef} className="hud-combo-fill" />
        </div>
      </div>

      <div className="hud-ladder">
        <div className="hud-micro">VELOCITY</div>
        <div className="hud-ticks" aria-hidden="true">
          {Array.from({ length: TICK_COUNT }, (_, row) => {
            const level = TICK_COUNT - 1 - row;
            const litCount = Math.round(clamp01(live.speed / RUNNER_TUNING.SPEED_MAX) * TICK_COUNT);
            return (
              <div
                key={level}
                ref={(el) => { speedTicksRef.current[row] = el; }}
                className={tickClass(level, litCount)}
              />
            );
          })}
        </div>
        <div ref={speedValRef} className="hud-speed">{whole(live.speed)}</div>
      </div>

      <div className="hud-hull" aria-label={`Hull ${clampHull(live.hp)} of ${RUNNER_TUNING.HP_MAX}`}>
        <div className="hud-hull-label">HULL</div>
        <div className="hud-hull-pips" aria-hidden="true">
          {Array.from({ length: RUNNER_TUNING.HP_MAX }, (_, index) => {
            const hull = clampHull(live.hp);
            const filled = index < hull;
            const modifier = filled ? (hull === 1 ? " is-filled is-critical" : " is-filled") : "";
            return (
              <div
                key={index}
                ref={(el) => { hullPipsRef.current[index] = el; }}
                className={`hud-hull-pip${modifier}`}
              />
            );
          })}
        </div>
      </div>

      {callout !== null && (
        <div key={callout.id} className="hud-callout" data-kind={callout.kind} role="status">
          {callout.text}
        </div>
      )}

      {banner !== null && (
        <div key={banner} className="hud-stage-banner" role="status">
          {`ENTERING ${banner}`}
        </div>
      )}

      {flash > 0 && <div key={flash} className="hud-flash" aria-hidden="true" />}

      {live.state === "ready" && (
        <>
          <div className="hud-title">
            <div className="hud-title-name">VOID CHASER</div>
            <button
              type="button"
              className="hud-cta"
              onMouseEnter={() => playUiHoverSfx()}
              onClick={startFlight}
            >
              <span>LAUNCH FLIGHT</span>
              <span className="vc-keycap">SPACE</span>
            </button>
            {previewBoard.length > 0 && (
              <div className="hud-title-board">
                <div className="hud-micro">
                  TOP 5
                  <span className="hud-board-source">{boardSource === "global" ? "GLOBAL" : "LOCAL"}</span>
                </div>
                <div className="hud-board-rows">
                  {previewBoard.map((entry, index) => (
                    <div key={entry.id ?? `${entry.name}-${index}`} className="hud-board-row">
                      <span className="hud-board-rank">{index + 1}</span>
                      <span className="hud-board-name">{entry.name}</span>
                      <span className="hud-board-score">{groupThin(entry.score)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="hud-ship-picker">
            <div className="hud-ship-row">
              <button
                type="button"
                className="hud-ship-step"
                aria-label="Previous ship"
                onMouseEnter={() => playUiHoverSfx()}
                onClick={() => {
                  playUiClickSfx();
                  cycleShip(-1);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M10.5 3L5.5 8L10.5 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
                </svg>
              </button>
              <span className="hud-ship-name">{ship.name}</span>
              <button
                type="button"
                className="hud-ship-step"
                aria-label="Next ship"
                onMouseEnter={() => playUiHoverSfx()}
                onClick={() => {
                  playUiClickSfx();
                  cycleShip(1);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M5.5 3L10.5 8L5.5 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
                </svg>
              </button>
            </div>
            <div className="hud-ship-trait">
              <span className="hud-ship-trait-name">{ship.trait.label}</span>
              <span className="hud-ship-trait-desc">{ship.trait.summary}</span>
            </div>
            <div className="hud-micro">A / D OR ARROWS TO CYCLE SHIP</div>
            <div className="hud-micro">DRAG SHIP TO INSPECT</div>
          </div>
          <div className="hud-controls">
            <span className="vc-keycap">WASD</span>
            <span>OR</span>
            <span className="vc-keycap">ARROWS</span>
            <span>TO STEER</span>
          </div>
        </>
      )}

      {live.state === "crashed" && (
        <div className="hud-card-stage">
          <section className="hud-card" aria-label="Run summary">
            <div className="hud-card-kicker">SIGNAL LOST</div>
            <div className="hud-card-title">FLIGHT ENDED</div>
          {newBest && <div className="hud-newbest">NEW RECORD</div>}
          <div className="hud-stats">
            <div className="hud-stat">
              <span className="hud-stat-label">DISTANCE</span>
              <span className="hud-stat-value">{`${distanceKm} km`}</span>
            </div>
            <div className="hud-stat">
              <span className="hud-stat-label">CRYSTALS</span>
              <span className="hud-stat-value">{whole(live.coins)}</span>
            </div>
            <div className="hud-stat">
              <span className="hud-stat-label">TOP SPEED</span>
              <span className="hud-stat-value">{topSpeed}</span>
            </div>
            <div className="hud-stat">
              <span className="hud-stat-label">SCORE</span>
              <span className="hud-stat-value">{groupThin(runScore)}</span>
            </div>
            {stageIndex > 0 && (
              <div className="hud-stat">
                <span className="hud-stat-label">GALAXY</span>
                <span className="hud-stat-value">{currentStage().name}</span>
              </div>
            )}
            <div className="hud-stat">
              <span className="hud-stat-label">TIME</span>
              <span className="hud-stat-value">{timeText}</span>
            </div>
            <div className="hud-stat">
              <span className="hud-stat-label">NEAR MISS</span>
              <span className="hud-stat-value">{whole(stats?.nearMisses ?? live.nearMissCount)}</span>
            </div>
            <div className="hud-stat">
              <span className="hud-stat-label">MAX COMBO</span>
              <span className="hud-stat-value">{whole(stats?.maxCombo ?? live.combo)}</span>
            </div>
          </div>
          <div className="hud-card-actions">
            <button
              type="button"
              className="hud-cta"
              onMouseEnter={() => playUiHoverSfx()}
              onClick={relaunch}
            >
              <span>FLY AGAIN</span>
              <span className="vc-keycap">R</span>
            </button>
            <button
              type="button"
              className="hud-debrief-btn"
              onMouseEnter={() => playUiHoverSfx()}
              onClick={openDebriefConsole}
            >
              Tactical Debrief
            </button>
          </div>
          <div className="hud-board">
            <h2 className="hud-board-head">
              TOP 10
              <span className="hud-board-source">{boardSource === "global" ? "GLOBAL" : "LOCAL"}</span>
            </h2>
            {qualifies && !savedSubmitted && (
              <div className="hud-board-form">
                <input
                  className="hud-board-input"
                  type="text"
                  maxLength={12}
                  placeholder="PILOT CALLSIGN"
                  aria-label="Pilot name"
                  value={pilotName}
                  onChange={(event) => setPilotName(event.currentTarget.value)}
                />
                <button
                  type="button"
                  className="hud-board-save"
                  onMouseEnter={() => playUiHoverSfx()}
                  onClick={submitScore}
                  disabled={pilotName.trim().length === 0 || submittingScore}
                >
                  {submittingScore ? "Saving..." : "Save"}
                </button>
              </div>
            )}
            {(savedSubmitted || !qualifies) && (
              <div className="hud-board-rows">
                {board.map((entry, index) => (
                  <div
                    key={entry.id ?? `${entry.name}-${index}`}
                    className={`hud-board-row${savedRank === index + 1 ? " is-saved" : ""}`}
                  >
                    <span className="hud-board-rank">{index + 1}</span>
                    <span className="hud-board-name">{entry.name}</span>
                    <span className="hud-board-score">{groupThin(entry.score)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          </section>
        </div>
      )}
    </div>
  );
}
