"use client";

import { Chakra_Petch, IBM_Plex_Mono } from "next/font/google";
import { useEffect, useRef, useState } from "react";
import type { RunnerSnapshot } from "../game/types";
import { mainRunner, restart, RUNNER_TUNING, snapshotOf } from "../game/runner";
import { currentStage, getStageState } from "../game/stages";

const chakra = Chakra_Petch({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

/** Poll cadence for the read-only runner: one snapshot per interval, never per frame. */
const REFRESH_MS = 100;
const TICK_COUNT = 12;
const PIP_COUNT = 10;
const BANNER_MS = 3000;

const STYLES = `
.hud-layer {
  --hud-void: #070B14;
  --hud-steel: #8A94A6;
  --hud-cyan: #59E0FF;
  --hud-gold: #FFD84D;
  --hud-alert: #FF5A47;
  --hud-violet: #B06AFF;
  --hud-amber: #FFB43C;
  --hud-white: #F2F6FF;
  --hud-line: rgba(138, 148, 166, 0.4);
  --hud-line-soft: rgba(138, 148, 166, 0.3);
  --hud-line-faint: rgba(138, 148, 166, 0.25);
  position: absolute;
  inset: 0;
  z-index: 5;
  overflow: hidden;
  pointer-events: none;
  color: var(--hud-white);
}
.hud-micro {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--hud-steel);
}
.hud-score {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
}
.hud-score-value {
  font-weight: 700;
  font-size: 44px;
  line-height: 1;
  letter-spacing: 0.04em;
  color: var(--hud-white);
  font-variant-numeric: tabular-nums;
}
.hud-rule {
  width: 220px;
  height: 1px;
  margin-top: 8px;
  background: var(--hud-line);
}
.hud-slowmo-slot {
  width: 220px;
  height: 2px;
  margin-top: 6px;
  overflow: hidden;
}
.hud-slowmo-fill {
  height: 100%;
  background: var(--hud-violet);
}
.hud-distance {
  margin-top: 6px;
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--hud-steel);
  font-variant-numeric: tabular-nums;
}
.hud-best {
  position: absolute;
  top: 16px;
  right: 20px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}
.hud-best-value {
  font-weight: 600;
  font-size: 16px;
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
  gap: 3px;
}
.hud-pip {
  width: 6px;
  height: 6px;
  border-radius: 2px;
  box-sizing: border-box;
  border: 1px solid var(--hud-line-soft);
}
.hud-pip.is-decade {
  border-color: rgba(255, 216, 77, 0.45);
}
.hud-pip.is-filled {
  background: var(--hud-gold);
  border-color: var(--hud-gold);
}
.hud-coins-count {
  font-weight: 700;
  font-size: 16px;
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
  border-radius: 50%;
  background: transparent;
}
.hud-shield.is-live .hud-shield-swatch {
  border-color: #BFE8FF;
  box-shadow: 0 0 8px rgba(191, 232, 255, 0.7);
}
.hud-shield-label {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #8A90A6;
}
.hud-shield.is-live .hud-shield-label {
  color: #BFE8FF;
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
  gap: 6px;
}
.hud-tick {
  width: 14px;
  height: 2px;
  background: var(--hud-line-faint);
}
.hud-tick.is-lit {
  background: var(--hud-cyan);
}
.hud-speed {
  font-size: 11px;
  letter-spacing: 0.06em;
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
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--hud-steel);
}
.hud-hull-pips {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hud-hull-pip {
  width: 26px;
  height: 10px;
  border-radius: 2px;
  background: var(--hud-line-faint);
}
.hud-hull-pip.is-filled {
  background: var(--hud-cyan);
}
.hud-hull-pip.is-filled.is-critical {
  background: var(--hud-amber);
}
.hud-title {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  text-align: center;
}
.hud-title-name {
  font-weight: 700;
  font-size: clamp(22px, 6.5vw, 64px);
  line-height: 1;
  letter-spacing: 0.18em;
  text-indent: 0.09em;
  white-space: nowrap;
  color: var(--hud-white);
  text-shadow: 0 0 18px rgba(89, 224, 255, 0.4), 0 0 48px rgba(89, 224, 255, 0.16);
}
.hud-title-sub {
  font-size: 13px;
  letter-spacing: 0.1em;
  color: var(--hud-steel);
  animation: hud-breathe 2.4s ease-in-out infinite;
}
.hud-title-best {
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--hud-steel);
  font-variant-numeric: tabular-nums;
}
.hud-title-best-value {
  color: var(--hud-white);
}
@keyframes hud-breathe {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .hud-title-sub { animation: none; opacity: 1; }
}
.hud-card {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  box-sizing: border-box;
  width: min(380px, calc(100% - 32px));
  padding: 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  pointer-events: auto;
  background: rgba(7, 11, 20, 0.86);
  border: 1px solid var(--hud-line-soft);
  border-radius: 6px;
}
.hud-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hud-fail-dot {
  width: 6px;
  height: 6px;
  border-radius: 2px;
  background: var(--hud-alert);
}
.hud-card-score {
  font-weight: 700;
  font-size: 48px;
  line-height: 1;
  letter-spacing: 0.04em;
  color: var(--hud-white);
  font-variant-numeric: tabular-nums;
}
.hud-newbest {
  padding: 5px 12px;
  border: 1px solid var(--hud-gold);
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
  color: var(--hud-gold);
}
.hud-stats {
  display: flex;
  align-items: stretch;
  justify-content: center;
  font-size: 12px;
  color: var(--hud-steel);
  font-variant-numeric: tabular-nums;
}
.hud-stat {
  padding: 0 14px;
}
.hud-stat + .hud-stat {
  border-left: 1px solid var(--hud-line-faint);
}
.hud-farthest {
  font-size: 12px;
  color: var(--hud-steel);
  font-variant-numeric: tabular-nums;
}
.hud-layer .hud-cta {
  min-height: 44px;
  padding: 0 28px;
  background: transparent;
  border: 1px solid var(--hud-cyan);
  border-radius: 4px;
  color: var(--hud-cyan);
  font-weight: 600;
  font-size: 14px;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.hud-layer .hud-cta:hover {
  background: var(--hud-cyan);
  color: var(--hud-void);
}
.hud-layer .hud-cta:focus-visible {
  outline: 2px solid var(--hud-cyan);
  outline-offset: 3px;
}
.hud-hint {
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--hud-steel);
}
.hud-stage-banner {
  position: absolute;
  top: 96px;
  left: 0;
  right: 0;
  text-align: center;
  font-weight: 700;
  font-size: 22px;
  line-height: 1.2;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--hud-white);
  text-shadow: 0 0 16px rgba(89, 224, 255, 0.42), 0 0 40px rgba(89, 224, 255, 0.16);
  animation: hud-banner-cycle 3s ease-out both;
}
@keyframes hud-banner-cycle {
  0% { opacity: 0; transform: translateY(-8px); }
  12% { opacity: 1; transform: translateY(0); }
  84% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(0); }
}
.hud-flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 45%, rgba(255,255,255,0) 72%);
  animation: hud-flash-cycle 0.6s ease-out forwards;
}
@keyframes hud-flash-cycle {
  from { opacity: 1; }
  to { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .hud-stage-banner { animation: none; opacity: 1; }
  .hud-flash { animation: none; opacity: 0; }
}
@media (max-width: 720px) {
  .hud-stage-banner { font-size: 16px; letter-spacing: 0.1em; }
}
@media (max-width: 720px) {
  .hud-score { top: 12px; }
  .hud-score-value { font-size: 30px; }
  .hud-rule, .hud-slowmo-slot { width: 160px; }
  .hud-coins, .hud-best { top: 12px; gap: 5px; }
  .hud-coins { left: 12px; }
  .hud-best { right: 12px; }
  .hud-ladder { right: 12px; top: auto; bottom: 14px; transform: none; }
  .hud-hull { left: 12px; top: auto; bottom: 14px; transform: none; }
  .hud-pips { gap: 2px; }
  .hud-pip { width: 5px; height: 5px; }
  .hud-card { padding: 22px 16px; gap: 12px; }
  .hud-card-score { font-size: 40px; }
  .hud-stat { padding: 0 8px; }
}
`;

/** Formats a whole number with thin-space thousands grouping, guarding corrupt input. */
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

/** Rounds a live value to a whole number, guarding corrupt input. */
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

function CoinRack({ coins, shield }: { coins: number; shield: boolean }) {
  const count = whole(coins);
  const filled = count % PIP_COUNT;
  return (
    <div className="hud-coins">
      <div className="hud-micro">COINS</div>
      <div className="hud-coins-row">
        <div className="hud-pips" aria-hidden="true">
          {Array.from({ length: PIP_COUNT }, (_, index) => (
            <div key={index} className={pipClass(index, filled)} />
          ))}
        </div>
        <div className={`hud-coins-count ${chakra.className}`}>{count}</div>
      </div>
      <ShieldIndicator shield={shield} />
    </div>
  );
}

function ShieldIndicator({ shield }: { shield: boolean }) {
  return (
    <div className={`hud-shield${shield ? " is-live" : ""}`}>
      <span className="hud-shield-swatch" aria-hidden="true" />
      <span className="hud-shield-label">SHIELD</span>
    </div>
  );
}

function SpeedLadder({ speed }: { speed: number }) {
  const litCount = Math.round(clamp01(speed / RUNNER_TUNING.SPEED_MAX) * TICK_COUNT);
  return (
    <div className="hud-ladder">
      <div className="hud-micro">SPEED</div>
      <div className="hud-ticks" aria-hidden="true">
        {Array.from({ length: TICK_COUNT }, (_, row) => {
          const level = TICK_COUNT - 1 - row;
          return (
            <div key={level} className={level < litCount ? "hud-tick is-lit" : "hud-tick"} />
          );
        })}
      </div>
      <div className="hud-speed">{whole(speed)}</div>
    </div>
  );
}

function HullBar({ hp }: { hp: number }) {
  const hull = clampHull(hp);
  const critical = hull === 1;
  return (
    <div className="hud-hull" aria-label={`Hull ${hull} of ${RUNNER_TUNING.HP_MAX}`}>
      <div className="hud-hull-label">HULL</div>
      <div className="hud-hull-pips" aria-hidden="true">
        {Array.from({ length: RUNNER_TUNING.HP_MAX }, (_, index) => {
          const filled = index < hull;
          const modifier = filled ? (critical ? " is-filled is-critical" : " is-filled") : "";
          return <div key={index} className={`hud-hull-pip${modifier}`} />;
        })}
      </div>
    </div>
  );
}

/**
 * Cockpit instrument strip for corridor mode: score, best, coins, speed ladder,
 * hull pips, slow-mo bar, title card and run summary, overlaid on the live scene.
 * Reads a plain snapshot of mainRunner() on a throttled rAF loop.
 */
export default function HUD() {
  const [live, setLive] = useState<RunnerSnapshot>(() => snapshotOf(mainRunner()));
  const [banner, setBanner] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const lastStageIndexRef = useRef(getStageState().index);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let frameId = 0;
    let lastTick = 0;

    const poll = (now: number): void => {
      frameId = requestAnimationFrame(poll);
      if (now - lastTick < REFRESH_MS) return;
      lastTick = now;
      setLive(snapshotOf(mainRunner()));
      const stageIndex = getStageState().index;
      if (stageIndex !== lastStageIndexRef.current) {
        lastStageIndexRef.current = stageIndex;
        setBanner(currentStage().name);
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
    };
  }, []);

  const relaunch = (): void => {
    const runner = mainRunner();
    restart(runner);
    setLive(snapshotOf(runner));
  };

  const distanceKm = groupThin(live.distance * RUNNER_TUNING.UNITS_PER_KM);
  const slowmoWidth = clamp01(live.slowmoRemainingS / RUNNER_TUNING.SLOWMO_DURATION_S) * 100;
  const newBest = live.score > 0 && live.score >= live.bestScore;
  const stageIndex = getStageState().index;

  return (
    <div className={`hud-layer ${plexMono.className}`}>
      <style>{STYLES}</style>

      <div className="hud-score">
        <div className="hud-micro">SCORE</div>
        <div className={`hud-score-value ${chakra.className}`}>{groupThin(live.score)}</div>
        <div className="hud-rule" aria-hidden="true" />
        <div className="hud-slowmo-slot" aria-hidden="true">
          {live.slowmoRemainingS > 0 && (
            <div className="hud-slowmo-fill" style={{ width: `${slowmoWidth}%` }} />
          )}
        </div>
        <div className="hud-distance">{`${distanceKm} km`}</div>
      </div>

      <div className="hud-best">
        <div className="hud-micro">BEST</div>
        <div className={`hud-best-value ${chakra.className}`}>{groupThin(live.bestScore)}</div>
      </div>

      <CoinRack coins={live.coins} shield={live.shield} />
      <SpeedLadder speed={live.speed} />
      <HullBar hp={live.hp} />

      {banner !== null && (
        <div key={banner} className={`hud-stage-banner ${chakra.className}`} role="status">
          {`ENTERING ${banner}`}
        </div>
      )}

      {flash > 0 && <div key={flash} className="hud-flash" aria-hidden="true" />}

      {live.state === "ready" && (
        <div className="hud-title">
          <div className={`hud-title-name ${chakra.className}`}>STARFARER</div>
          <div className="hud-title-sub">press space to launch</div>
          {live.bestScore > 0 && (
            <div className="hud-title-best">
              best <span className="hud-title-best-value">{groupThin(live.bestScore)}</span>
            </div>
          )}
        </div>
      )}

      {live.state === "crashed" && (
        <section className="hud-card" aria-label="Run summary">
          <div className="hud-card-head">
            <span className="hud-fail-dot" aria-hidden="true" />
            <span className="hud-micro">RUN ENDED</span>
          </div>
          <div className={`hud-card-score ${chakra.className}`}>{groupThin(live.score)}</div>
          {newBest && <div className="hud-newbest">NEW BEST</div>}
          <div className="hud-stats">
            <div className="hud-stat">{`${distanceKm} km`}</div>
            <div className="hud-stat">{`${whole(live.coins)} coins`}</div>
            <div className="hud-stat">{whole(live.speed)}</div>
          </div>
          {stageIndex > 0 && (
            <div className="hud-farthest">{`farthest galaxy: ${currentStage().name}`}</div>
          )}
          <button type="button" className={`hud-cta ${chakra.className}`} onClick={relaunch}>
            Fly again
          </button>
          <div className="hud-hint">or press R</div>
        </section>
      )}
    </div>
  );
}
