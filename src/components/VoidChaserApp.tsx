"use client";

import dynamic from "next/dynamic";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  isPaused,
  setPaused,
  subscribePause,
  togglePause,
} from "../game/pause";
import { mainRunner, restart } from "../game/runner";
import { STAGE_CATALOG } from "../game/stages";
import {
  musicSnapshot,
  setMusicVolume,
  startMusic,
  subscribeMusic,
  toggleMusicMute,
} from "../game/audio";
import {
  graphicsSnapshot,
  subscribeGraphics,
  toggleGraphicsMode,
} from "../game/graphics";
import FlightDirector, { type DirectorTab } from "./FlightDirector";
import HUD from "./HUD";
import InfoModal from "./InfoModal";
import LeaderboardModal from "./LeaderboardModal";

const SolarSystemCanvas = dynamic(
  () => import("../scene/SolarSystemCanvas"),
  { ssr: false },
);

const APP_STYLE = `
.sf-app .hud-best {
  top: 60px;
}
.sf-quickbar {
  position: fixed;
  top: 12px;
  right: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 6;
}
.sf-quick-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 36px;
  padding: 0 8px;
  background: rgba(6, 12, 26, 0.56);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(89, 224, 255, 0.2);
  border-radius: 2px;
  color: #8fa0be;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
  transition: color 160ms ease, border-color 160ms ease, background 160ms ease;
}
.sf-quick-btn:hover {
  color: #59e0ff;
  border-color: #59e0ff;
  background: rgba(89, 224, 255, 0.12);
}
.sf-music {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.sf-music-slider {
  width: 68px;
  height: 36px;
  background: transparent;
  cursor: pointer;
  accent-color: #59e0ff;
}

/* Pause / Settings modal internals */
.vc-pause-actions {
  display: grid;
  gap: 8px;
}
.vc-pause-audio {
  padding: 10px 12px;
  background: rgba(4, 8, 18, 0.68);
  border: 1px solid rgba(89, 224, 255, 0.18);
  border-radius: 3px;
  display: grid;
  gap: 8px;
}
.vc-pause-audio-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.vc-pause-slider {
  flex: 1 1 auto;
  accent-color: #59e0ff;
  cursor: pointer;
}

/* Rules modal internals */
.vc-rules-controls {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.vc-rules-control-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  background: rgba(4, 8, 18, 0.68);
  border: 1px solid rgba(138, 148, 166, 0.16);
  border-radius: 3px;
}
.vc-rules-key {
  color: #8a94a6;
}
.vc-rules-val {
  color: #59e0ff;
  font-weight: 600;
}
.vc-rules-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.vc-rules-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: rgba(4, 8, 18, 0.68);
  border: 1px solid rgba(138, 148, 166, 0.16);
  border-radius: 3px;
}
.vc-rules-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 18px;
  width: 18px;
  height: 18px;
}
.vc-rules-desc {
  font-size: 11.5px;
  line-height: 1.45;
  color: #f2f6ff;
}
.vc-rules-galaxies {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 5px;
}
.vc-rules-galaxy {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  background: rgba(4, 8, 18, 0.68);
  border: 1px solid rgba(138, 148, 166, 0.16);
  border-radius: 3px;
  font-size: 11.5px;
}
.vc-rules-galaxy-name {
  color: #f2f6ff;
}
.vc-rules-galaxy-dist {
  color: #59e0ff;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
@media (max-width: 720px) {
  .sf-music-slider {
    display: none;
  }
}
`;

export default function VoidChaserApp() {
  const [directorOpen, setDirectorOpen] = useState(false);
  const [directorTab, setDirectorTab] = useState<DirectorTab>("debrief");
  const [rulesOpen, setRulesOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const paused = useSyncExternalStore(subscribePause, isPaused, isPaused);
  const music = useSyncExternalStore(
    subscribeMusic,
    musicSnapshot,
    musicSnapshot,
  );
  const graphicsMode = useSyncExternalStore(
    subscribeGraphics,
    graphicsSnapshot,
    graphicsSnapshot,
  );
  const { volume, muted } = music;
  const rulesToggleRef = useRef<HTMLButtonElement>(null);
  const pauseToggleRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pauseOverlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpenConsole = () => {
      setDirectorTab("debrief");
      setDirectorOpen(true);
    };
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
        'button, [href], input, [tabindex]:not([tabindex="-1"])',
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
    startMusic();
  }, []);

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
          aria-label="Leaderboard"
          aria-expanded={leaderboardOpen}
          onClick={(): void => setLeaderboardOpen((open) => !open)}
        >
          RANKS
        </button>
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
          aria-label="Flight Director Overlay"
          aria-expanded={directorOpen}
          onClick={(): void => setDirectorOpen((open) => !open)}
        >
          HUD
        </button>
      </div>

      <div className="sf-shell">
        <main
          className="sf-center"
          style={{ gridTemplateRows: "minmax(0, 1fr)" }}
        >
          <div className="sf-viewport" aria-label="Endless space corridor viewport">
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
      </div>

      <FlightDirector
        open={directorOpen}
        activeTab={directorTab}
        onTabChange={setDirectorTab}
        onOpen={(tab): void => {
          if (tab) setDirectorTab(tab);
          setDirectorOpen(true);
        }}
        onClose={(): void => setDirectorOpen(false)}
      />

      {paused && !rulesOpen && !leaderboardOpen ? (
        <div
          className="vc-modal-overlay"
          ref={pauseOverlayRef}
          onKeyDown={handlePauseKeyDown}
        >
          <div
            className="vc-modal vc-modal--narrow"
            role="dialog"
            aria-modal="true"
            aria-label="Paused and Settings"
          >
            <header className="vc-modal-head">
              <h2 className="vc-modal-title">PAUSED // SETTINGS</h2>
              <button
                type="button"
                className="vc-modal-close"
                aria-label="Resume game"
                onClick={resumeFromMenu}
              >
                ×
              </button>
            </header>

            <div className="vc-modal-body">
              <div className="vc-pause-audio">
                <span className="vc-modal-section-title">AUDIO</span>
                <div className="vc-pause-audio-row">
                  <button
                    type="button"
                    className="vc-modal-btn"
                    onClick={toggleMusicMute}
                  >
                    {muted ? "UNMUTE" : "MUTE"}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    aria-label="Pause music volume"
                    className="vc-pause-slider"
                    onChange={(event): void => {
                      if (muted) toggleMusicMute();
                      setMusicVolume(Number(event.target.value));
                    }}
                  />
                </div>
              </div>

              <div className="vc-pause-audio">
                <span className="vc-modal-section-title">GRAPHICS</span>
                <div className="vc-pause-audio-row">
                  <span style={{ color: "#8a94a6", fontSize: "11px" }}>
                    {graphicsMode === "low-power" ? "Low Power (No Bloom)" : "Standard (Bloom + 1.5x DPR)"}
                  </span>
                  <button
                    type="button"
                    className="vc-modal-btn"
                    onClick={() => toggleGraphicsMode()}
                  >
                    {graphicsMode === "low-power" ? "LOW POWER" : "STANDARD"}
                  </button>
                </div>
              </div>

              <div className="vc-pause-actions">
                <button
                  type="button"
                  className="vc-modal-btn vc-modal-btn--full"
                  autoFocus
                  onClick={resumeFromMenu}
                >
                  RESUME FLIGHT
                </button>
                <button
                  type="button"
                  className="vc-modal-btn vc-modal-btn--full"
                  onClick={(): void => setRulesOpen(true)}
                >
                  RULES &amp; LEGEND
                </button>
                <button
                  type="button"
                  className="vc-modal-btn vc-modal-btn--full"
                  onClick={(): void => setLeaderboardOpen(true)}
                >
                  GLOBAL LEADERBOARD
                </button>
                <button
                  type="button"
                  className="vc-modal-btn vc-modal-btn--full"
                  onClick={quitToTitle}
                >
                  QUIT TO TITLE
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {rulesOpen ? (
        <div
          className="vc-modal-overlay"
          onClick={closeRules}
        >
          <div
            className="vc-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Rules"
            ref={dialogRef}
            onClick={(event): void => event.stopPropagation()}
            onKeyDown={handleDialogKeyDown}
          >
            <header className="vc-modal-head">
              <h2 className="vc-modal-title">FLIGHT RULES &amp; LEGEND</h2>
              <button
                type="button"
                className="vc-modal-close"
                aria-label="Close Rules"
                autoFocus
                onClick={closeRules}
              >
                ×
              </button>
            </header>

            <div className="vc-modal-body">
              <section aria-label="Controls">
                <h3 className="vc-modal-section-title">Controls</h3>
                <ul className="vc-rules-controls">
                  <li className="vc-rules-control-row">
                    <span className="vc-rules-key">WASD / Arrows</span>
                    <span className="vc-rules-val">Steer &amp; Cycle Ship</span>
                  </li>
                  <li className="vc-rules-control-row">
                    <span className="vc-rules-key">Space</span>
                    <span className="vc-rules-val">Launch Flight</span>
                  </li>
                  <li className="vc-rules-control-row">
                    <span className="vc-rules-key">R</span>
                    <span className="vc-rules-val">Restart Run</span>
                  </li>
                  <li className="vc-rules-control-row">
                    <span className="vc-rules-key">Esc / P</span>
                    <span className="vc-rules-val">Pause / Settings</span>
                  </li>
                </ul>
              </section>

              <section aria-label="Legend">
                <h3 className="vc-modal-section-title">Pickups &amp; Hazards</h3>
                <ul className="vc-rules-legend">
                  <li className="vc-rules-row">
                    <span className="vc-rules-swatch" aria-hidden="true">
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
                    <span className="vc-rules-desc">
                      Crystal: worth 10 score (chain within 2.5s for 2x to 4x combos).
                    </span>
                  </li>
                  <li className="vc-rules-row">
                    <span className="vc-rules-swatch" aria-hidden="true">
                      <span
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: "50%",
                          background: "#9AA1AC",
                        }}
                      />
                    </span>
                    <span className="vc-rules-desc">
                      Rocks, satellites and debris: cost 1 hull point without a shield.
                    </span>
                  </li>
                  <li className="vc-rules-row">
                    <span className="vc-rules-swatch" aria-hidden="true">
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
                    <span className="vc-rules-desc">
                      Shield: absorbs a hit with no damage. Every run starts with one.
                    </span>
                  </li>
                  <li className="vc-rules-row">
                    <span className="vc-rules-swatch" aria-hidden="true">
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
                    <span className="vc-rules-desc">
                      Slow motion: forward speed at 0.45x for 3.5 seconds.
                    </span>
                  </li>
                  <li className="vc-rules-row">
                    <span className="vc-rules-swatch" aria-hidden="true">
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
                    <span className="vc-rules-desc">
                      Repair: restores 1 hull point, only spawns when you are damaged.
                    </span>
                  </li>
                </ul>
              </section>

              <section aria-label="Galaxies">
                <h3 className="vc-modal-section-title">Galaxies</h3>
                <ul className="vc-rules-galaxies">
                  {STAGE_CATALOG.map((stage) => (
                    <li key={stage.id} className="vc-rules-galaxy">
                      <span className="vc-rules-galaxy-name">{stage.name}</span>
                      <span className="vc-rules-galaxy-dist">
                        {`${stage.milestoneDistance.toLocaleString("en-US")} km`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      ) : null}

      {infoOpen ? <InfoModal onClose={(): void => setInfoOpen(false)} /> : null}
      {leaderboardOpen ? <LeaderboardModal onClose={(): void => setLeaderboardOpen(false)} /> : null}
    </div>
  );
}
