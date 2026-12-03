"use client";

import dynamic from "next/dynamic";
import { Bungee_Hairline } from "next/font/google";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { TEXTURE_MANIFEST } from "../game/system";
import { loadDiscoveries } from "../game/store";
import { lastRun, formatRunReport } from "../game/run-stats";
import { DIRECTOR_META } from "../game/director-data";
import { loadBoard } from "../game/leaderboard";
import {
  isPaused,
  setPaused,
  subscribePause,
  togglePause,
} from "../game/pause";
import { mainRunner, restart } from "../game/runner";
import { scoreFor } from "../game/score";
import { STAGE_CATALOG } from "../game/stages";
import {
  musicSnapshot,
  setMusicVolume,
  startMusic,
  subscribeMusic,
  toggleMusicMute,
} from "../game/audio";
import FlightDirector from "./FlightDirector";
import HUD from "./HUD";
import InfoModal from "./InfoModal";

const SolarSystemCanvas = dynamic(
  () => import("../scene/SolarSystemCanvas"),
  { ssr: false },
);

const bungee = Bungee_Hairline({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const APP_STYLE = `
@media (min-width: 1101px) {
  .sf-app .sf-shell {
    grid-template-columns: minmax(0, 1fr) 330px;
  }
  .sf-app .sf-shell.sf-shell--console-closed {
    grid-template-columns: minmax(0, 1fr);
  }
}
.sf-app.sf-app {
  grid-template-rows: minmax(0, 1fr);
}
.sf-app .hud-best {
  top: 60px;
}
.sf-quickbar {
  position: fixed;
  top: 12px;
  right: 12px;
  display: flex;
  gap: 6px;
  z-index: 6;
}
.sf-quick-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  background: transparent;
  border: none;
  color: #8fa0be;
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: color 160ms ease;
}
.sf-quick-btn:hover {
  color: #8be9fd;
}
.sf-music {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.sf-music-slider {
  width: 72px;
  height: 44px;
  background: transparent;
  cursor: pointer;
  accent-color: #8be9fd;
}
.sf-pause-overlay {
  position: fixed;
  inset: 0;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(5, 6, 15, 0.72);
}
.sf-pause-menu {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  width: min(340px, calc(100vw - 48px));
}
.sf-pause-title {
  margin: 0 0 20px;
  font-size: 28px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-indent: 0.1em;
  text-align: center;
  color: #f4f7ff;
}
.sf-pause-action {
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 0;
  background: transparent;
  border: none;
  color: #8fa0be;
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-indent: 0.3em;
  text-align: center;
  cursor: pointer;
  transition: color 160ms ease;
}
.sf-pause-action:hover {
  color: #f4f7ff;
}
.sf-console-btn {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 16px;
  background: transparent;
  border: 1px solid rgba(98, 114, 164, 0.4);
  color: #8fa0be;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}
.sf-app .sf-director-wrap {
  overflow-y: auto;
}
.sf-console-credits {
  margin-top: 12px;
  border-top: 1px solid rgba(98, 114, 164, 0.35);
  padding-top: 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.5;
  color: #8fa0be;
}
.sf-console-credits summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: #8fa0be;
  transition: color 160ms ease;
}
.sf-console-credits summary:hover {
  color: #8be9fd;
}
.sf-console-credits summary:focus-visible {
  outline: 2px solid #ffb86c;
  outline-offset: 2px;
}
.sf-console-credits-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.sf-console-credits-item {
  display: grid;
  gap: 2px;
}
.sf-console-credits-key {
  color: #8be9fd;
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.sf-console-credits-credit {
  color: #f4f7ff;
  overflow-wrap: anywhere;
}
.sf-console-credits-license {
  color: #8fa0be;
}
.sf-console-btn:hover,
.sf-rules-close:hover {
  border-color: rgba(139, 233, 253, 0.6);
  color: #8be9fd;
}
.sf-rules-overlay {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(5, 6, 15, 0.72);
}
.sf-rules-dialog {
  position: relative;
  width: calc(100% - 48px);
  max-width: 460px;
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  padding: 0;
  background: transparent;
  border: none;
  font-family: var(--font-mono);
}
.sf-rules-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.sf-rules-title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: #f4f7ff;
}
.sf-rules-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  min-width: 44px;
  padding: 0;
  background: transparent;
  border: none;
  color: #8fa0be;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  transition: color 160ms ease;
}
.sf-rules-section {
  margin-top: 20px;
}
.sf-rules-section-title {
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #8be9fd;
}
.sf-rules-controls {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
}
.sf-rules-key {
  color: #8fa0be;
}
.sf-rules-val {
  color: #8be9fd;
}
.sf-rules-legend {
  list-style: none;
  margin: 0;
  padding: 0;
}
.sf-rules-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(98, 114, 164, 0.2);
}
.sf-rules-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 18px;
  width: 18px;
  height: 18px;
  margin-right: 10px;
  vertical-align: middle;
}
.sf-rules-desc {
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
  color: #f4f7ff;
}
.sf-rules-galaxies {
  list-style: none;
  margin: 0;
  padding: 0;
  font-family: var(--font-mono);
}
.sf-rules-galaxy {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid rgba(98, 114, 164, 0.2);
  font-size: 12px;
}
.sf-rules-galaxy-name {
  color: #f4f7ff;
}
.sf-rules-galaxy-dist {
  color: #8be9fd;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.sf-run-report {
  padding: 10px 12px 12px;
  border-top: 1px solid rgba(98, 114, 164, 0.35);
  font-family: var(--font-mono);
  font-size: 11px;
  color: #8fa0be;
}
.sf-run-report-title {
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #8fa0be;
}
.sf-run-report pre {
  margin: 0;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: #f4f7ff;
}
.sf-run-report-empty {
  margin: 0;
  color: #8fa0be;
}
.sf-run-report-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.sf-run-spec {
  display: grid;
  gap: 4px;
  margin: 8px 0;
  padding: 8px 10px;
  background: rgba(7, 11, 20, 0.72);
  border: 1px solid rgba(139, 233, 253, 0.2);
  border-radius: 4px;
}
.sf-run-spec-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 3px 0;
  border-bottom: 1px solid rgba(138, 148, 166, 0.14);
  font-size: 11px;
}
.sf-run-spec-row:last-child {
  border-bottom: none;
}
.sf-run-spec-k {
  color: #8a94a6;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  font-size: 10px;
}
.sf-run-spec-v {
  color: #f2f6ff;
  font-variant-numeric: tabular-nums;
}
a.sf-console-btn {
  text-decoration: none;
}
a.sf-console-btn:focus-visible {
  outline: 2px solid #ffb86c;
  outline-offset: 2px;
}
`;

function formatKm(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export default function VoidChaserApp() {
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [runTick, setRunTick] = useState(0);
  const [reportCopied, setReportCopied] = useState(false);
  const paused = useSyncExternalStore(subscribePause, isPaused, isPaused);
  const music = useSyncExternalStore(
    subscribeMusic,
    musicSnapshot,
    musicSnapshot,
  );
  const { volume, muted } = music;
  const rulesToggleRef = useRef<HTMLButtonElement>(null);
  const pauseToggleRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pauseOverlayRef = useRef<HTMLDivElement>(null);
  const copyResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onOpenConsole = () => setConsoleOpen(true);
    window.addEventListener("voidchaser:open-console", onOpenConsole);
    return () => window.removeEventListener("voidchaser:open-console", onOpenConsole);
  }, []);

  const closeRules = (): void => {
    setRulesOpen(false);
    rulesToggleRef.current?.focus();
  };

  const resumeFromMenu = (): void => {
    setPaused(false);
    pauseToggleRef.current?.focus();
  };

  const quitToTitle = (): void => {
    restart(mainRunner());
    setPaused(false);
    pauseToggleRef.current?.focus();
  };

  const handleDialogKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ): void => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      closeRules();
      return;
    }
    if (event.key === "Tab") {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button, [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("disabled"));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const outside = active === null || !dialog.contains(active);
      if (event.shiftKey && (outside || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const handlePauseKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ): void => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      resumeFromMenu();
      return;
    }
    const isTab = event.key === "Tab";
    const navigateUp = event.key === "ArrowUp" || event.code === "KeyW";
    const navigateDown = event.key === "ArrowDown" || event.code === "KeyS";
    if (!isTab && !navigateUp && !navigateDown) return;
    const overlay = pauseOverlayRef.current;
    if (!overlay) return;
    const focusables = Array.from(
      overlay.querySelectorAll<HTMLElement>(
        'button, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => !element.hasAttribute("disabled"));
    if (focusables.length === 0) return;
    const active = document.activeElement;
    const outside = active === null || !overlay.contains(active);
    if (navigateUp || navigateDown) {
      event.preventDefault();
      event.stopPropagation();
      const current = outside
        ? -1
        : focusables.findIndex((element) => element === active);
      let next: number;
      if (current === -1) {
        next = navigateUp ? focusables.length - 1 : 0;
      } else {
        const delta = navigateUp ? -1 : 1;
        next = (current + delta + focusables.length) % focusables.length;
      }
      focusables[next].focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && (outside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (outside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    loadDiscoveries();
  }, []);

  useEffect(() => {
    startMusic();
  }, []);

  useEffect(() => {
    if (!consoleOpen) return;
    const refreshTimer = setInterval(() => setRunTick((n) => n + 1), 1000);
    return () => clearInterval(refreshTimer);
  }, [consoleOpen]);

  useEffect(() => {
    return () => {
      if (copyResetRef.current !== null) {
        clearTimeout(copyResetRef.current);
      }
    };
  }, []);

  const copyRunReport = async (): Promise<void> => {
    const stats = lastRun();
    if (!stats) return;
    try {
      await navigator.clipboard.writeText(formatRunReport(stats));
      setReportCopied(true);
      if (copyResetRef.current !== null) {
        clearTimeout(copyResetRef.current);
      }
      copyResetRef.current = setTimeout(() => setReportCopied(false), 1500);
    } catch {
      setReportCopied(false);
    }
  };

  void runTick;
  const stats = lastRun();

  const submitToHub = async (): Promise<void> => {
    if (stats === null) return;
    const name = loadBoard()[0]?.name ?? "PILOT";
    const score = scoreFor(stats.distance, stats.coins, stats.bonusScore ?? 0);
    try {
      await navigator.clipboard.writeText(`${name} ${score}`);
    } catch {
      setReportCopied(false);
    }
    window.open(DIRECTOR_META.agentUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="sf-app">
      <style>{APP_STYLE}</style>
      <div className="sf-quickbar">
        <div className="sf-music">
          <button
            type="button"
            className="sf-quick-btn"
            aria-label={muted ? "Unmute music" : "Mute music"}
            aria-pressed={!muted}
            style={{ opacity: muted ? 0.45 : 1 }}
            onClick={toggleMusicMute}
          >
            ♪
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label="Music volume"
            className="sf-music-slider"
            onChange={(event): void => {
              if (muted) {
                toggleMusicMute();
              }
              setMusicVolume(Number(event.target.value));
            }}
          />
        </div>
        <button
          type="button"
          className="sf-quick-btn"
          aria-label="About and credits"
          aria-expanded={infoOpen}
          onClick={(): void => setInfoOpen((open) => !open)}
        >
          INFO
        </button>
        <button
          type="button"
          className="sf-quick-btn"
          aria-label="Rules"
          aria-expanded={rulesOpen}
          ref={rulesToggleRef}
          onClick={(): void => setRulesOpen((open) => !open)}
        >
          ?
        </button>
        <button
          type="button"
          className="sf-quick-btn"
          aria-label="Pause"
          ref={pauseToggleRef}
          onClick={(): void => {
            togglePause(mainRunner().state === "flying");
          }}
        >
          ||
        </button>
        <button
          type="button"
          className="sf-quick-btn"
          aria-label="Console"
          aria-expanded={consoleOpen}
          onClick={(): void => setConsoleOpen((open) => !open)}
        >
          &gt;&gt;
        </button>
      </div>

      <div
        className={
          consoleOpen ? "sf-shell" : "sf-shell sf-shell--console-closed"
        }
      >
        <main
          className="sf-center"
          style={{ gridTemplateRows: "minmax(0, 1fr)" }}
        >
          <div className="sf-viewport" aria-label="Solar system viewport">
            <SolarSystemCanvas />
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 2,
              }}
            >
              <HUD />
            </div>
          </div>
        </main>

        {consoleOpen ? (
          <aside className="sf-director-wrap" aria-label="Flight Director">
            <section className="sf-run-report" aria-label="Last run report">
              <h2 className="sf-run-report-title">Last run</h2>
              {stats !== null ? (
                <>
                  <div className="sf-run-spec">
                    <div className="sf-run-spec-row">
                      <span className="sf-run-spec-k">Score</span>
                      <span className="sf-run-spec-v">
                        {scoreFor(stats.distance, stats.coins, stats.bonusScore ?? 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="sf-run-spec-row">
                      <span className="sf-run-spec-k">Distance</span>
                      <span className="sf-run-spec-v">{`${Math.floor(stats.distance)} km`}</span>
                    </div>
                    <div className="sf-run-spec-row">
                      <span className="sf-run-spec-k">Crystals / Max Combo</span>
                      <span className="sf-run-spec-v">
                        {`${stats.coins} / ${stats.maxCombo ?? 0}x`}
                      </span>
                    </div>
                    <div className="sf-run-spec-row">
                      <span className="sf-run-spec-k">Near Misses</span>
                      <span className="sf-run-spec-v">{stats.nearMisses ?? 0}</span>
                    </div>
                    <div className="sf-run-spec-row">
                      <span className="sf-run-spec-k">Galaxy</span>
                      <span className="sf-run-spec-v">
                        {STAGE_CATALOG[Math.min(stats.galaxyIndex, STAGE_CATALOG.length - 1)]?.name ?? "Violet Drift"}
                      </span>
                    </div>
                  </div>
                  <div className="sf-run-report-actions">
                    <button
                      type="button"
                      className="sf-console-btn"
                      onClick={copyRunReport}
                    >
                      {reportCopied ? "Copied" : "Copy report"}
                    </button>
                    <button
                      type="button"
                      className="sf-console-btn"
                      onClick={submitToHub}
                    >
                      Submit to hub
                    </button>
                    <a
                      className="sf-console-btn"
                      href={DIRECTOR_META.agentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ask the Flight Director
                    </a>
                  </div>
                </>
              ) : (
                <p className="sf-run-report-empty">
                  No run recorded yet.
                </p>
              )}
            </section>
            <FlightDirector />
            <details className="sf-console-credits">
              <summary>Credits</summary>
              <p className="sf-console-credits-item">
                Real kernel and real TLE satellites, staged log distance
                compression, warp as time compression, point mass bodies,
                procedural debris.
              </p>
              <p className="sf-console-credits-item">
                Stage skies: NASA/ESA Hubble Space Telescope images
                (public domain / CC BY 4.0).
              </p>
              <p className="sf-console-credits-item">
                Ships: Liz Reddington (2 models) and T-65 X-Wing by Ti
                Kawamoto, [CC-BY] via Poly Pizza. Soundtrack: Cyberpunk by
                Monume.
              </p>
              <ul className="sf-console-credits-list">
                {TEXTURE_MANIFEST.map((entry) => (
                  <li key={entry.key} className="sf-console-credits-item">
                    <span className="sf-console-credits-key">
                      {entry.key}
                    </span>
                    <span className="sf-console-credits-credit">
                      {entry.credit}
                    </span>
                    <span className="sf-console-credits-license">
                      {entry.license}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </aside>
        ) : null}
      </div>

      {paused && !rulesOpen ? (
        <div
          className="sf-pause-overlay"
          ref={pauseOverlayRef}
          onKeyDown={handlePauseKeyDown}
        >
          <div
            className="sf-pause-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Paused"
          >
            <h2 className={`sf-pause-title ${bungee.className}`}>PAUSED</h2>
            <button
              type="button"
              className="sf-pause-action"
              autoFocus
              onClick={resumeFromMenu}
            >
              RESUME
            </button>
            <button
              type="button"
              className="sf-pause-action"
              onClick={(): void => setRulesOpen(true)}
            >
              RULES
            </button>
            <button
              type="button"
              className="sf-pause-action"
              onClick={quitToTitle}
            >
              QUIT TO TITLE
            </button>
          </div>
        </div>
      ) : null}

      {rulesOpen ? (
        <div
          className="sf-rules-overlay"
          onClick={closeRules}
        >
          <div
            className="sf-rules-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Rules"
            ref={dialogRef}
            onClick={(event): void => event.stopPropagation()}
            onKeyDown={handleDialogKeyDown}
          >
            <div className="sf-rules-head">
              <h2 className="sf-rules-title">Rules</h2>
              <button
                type="button"
                className="sf-rules-close"
                autoFocus
                onClick={closeRules}
              >
                Close
              </button>
            </div>

            <section className="sf-rules-section" aria-label="Controls">
              <h3 className="sf-rules-section-title">Controls</h3>
              <ul className="sf-rules-controls">
                <li>
                  <span className="sf-rules-key">WASD or arrows:</span>{" "}
                  <span className="sf-rules-val">steer</span>
                </li>
                <li>
                  <span className="sf-rules-key">Space:</span>{" "}
                  <span className="sf-rules-val">launch</span>
                </li>
                <li>
                  <span className="sf-rules-key">R:</span>{" "}
                  <span className="sf-rules-val">restart</span>
                </li>
              </ul>
            </section>

            <section className="sf-rules-section" aria-label="Legend">
              <h3 className="sf-rules-section-title">Legend</h3>
              <ul className="sf-rules-legend">
                <li className="sf-rules-row">
                  <span className="sf-rules-swatch" aria-hidden="true">
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        background: "#4DA6FF",
                        transform: "rotate(45deg)",
                        boxShadow: "0 0 6px rgba(77, 166, 255, 0.7)",
                      }}
                    />
                  </span>
                  <span className="sf-rules-desc">Crystal: worth 10 score.</span>
                </li>
                <li className="sf-rules-row">
                  <span className="sf-rules-swatch" aria-hidden="true">
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: "50%",
                        background: "#9AA1AC",
                      }}
                    />
                  </span>
                  <span className="sf-rules-desc">
                    Rocks, satellites and debris: cost 1 hull point without a
                    shield.
                  </span>
                </li>
                <li className="sf-rules-row">
                  <span className="sf-rules-swatch" aria-hidden="true">
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: "50%",
                        background: "transparent",
                        border: "3px solid #BFE8FF",
                        boxShadow: "0 0 6px rgba(191, 232, 255, 0.7)",
                      }}
                    />
                  </span>
                  <span className="sf-rules-desc">
                    Shield: absorbs a hit with no damage. You always start
                    with one.
                  </span>
                </li>
                <li className="sf-rules-row">
                  <span className="sf-rules-swatch" aria-hidden="true">
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        background: "#B06AFF",
                        border: "1px solid rgba(255, 255, 255, 0.35)",
                        boxShadow: "0 0 6px rgba(176, 110, 255, 0.6)",
                      }}
                    />
                  </span>
                  <span className="sf-rules-desc">
                    Slow motion: forward speed at 0.45x for 3.5 seconds.
                  </span>
                </li>
                <li className="sf-rules-row">
                  <span className="sf-rules-swatch" aria-hidden="true">
                    <span
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: "50%",
                        background: "#6BFF8F",
                        boxShadow: "0 0 6px rgba(107, 255, 143, 0.6)",
                      }}
                    />
                  </span>
                  <span className="sf-rules-desc">
                    Repair: restores 1 hull point, only when you are damaged.
                  </span>
                </li>
              </ul>
            </section>

            <section className="sf-rules-section" aria-label="Galaxies">
              <h3 className="sf-rules-section-title">GALAXIES</h3>
              <ul className="sf-rules-galaxies">
                {STAGE_CATALOG.map((stage) => (
                  <li key={stage.id} className="sf-rules-galaxy">
                    <span className="sf-rules-galaxy-name">
                      {stage.name}
                    </span>
                    <span className="sf-rules-galaxy-dist">
                      {`at ${stage.milestoneDistance} distance`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      ) : null}
      {infoOpen ? <InfoModal onClose={(): void => setInfoOpen(false)} /> : null}
    </div>
  );
}
