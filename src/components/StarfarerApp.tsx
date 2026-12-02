"use client";

import dynamic from "next/dynamic";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { TEXTURE_MANIFEST } from "../game/system";
import { loadDiscoveries } from "../game/store";
import { lastRun, formatRunReport } from "../game/run-stats";
import { DIRECTOR_META } from "../game/director-data";
import FlightDirector from "./FlightDirector";
import HUD from "./HUD";

const SolarSystemCanvas = dynamic(
  () => import("../scene/SolarSystemCanvas"),
  { ssr: false },
);

const APP_STYLE = `
@media (min-width: 1101px) {
  .sf-app .sf-shell {
    grid-template-columns: minmax(0, 1fr) 330px;
  }
  .sf-app .sf-shell.sf-shell--console-closed {
    grid-template-columns: minmax(0, 1fr);
  }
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
  padding: 24px;
  background: #0d1320;
  border: 1px solid rgba(98, 114, 164, 0.4);
  border-radius: 6px;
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
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #8fa0be;
}
.sf-rules-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  min-width: 44px;
  padding: 0 16px;
  background: transparent;
  border: 1px solid rgba(98, 114, 164, 0.4);
  color: #8fa0be;
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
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

export default function StarfarerApp() {
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [runTick, setRunTick] = useState(0);
  const [reportCopied, setReportCopied] = useState(false);
  const rulesToggleRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const copyResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeRules = (): void => {
    setRulesOpen(false);
    rulesToggleRef.current?.focus();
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

  useEffect(() => {
    loadDiscoveries();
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

  return (
    <div className="sf-app">
      <style>{APP_STYLE}</style>
      <header className="sf-topbar">
        <div className="sf-brand-block">
          <h1 className="sf-brand">STARFARER</h1>
          <p className="sf-tagline">
            A solar system you can fly, with an AI flight director
          </p>
        </div>
        <div className="sf-chips">
          <button
            type="button"
            className="sf-console-btn"
            aria-expanded={consoleOpen}
            onClick={(): void => setConsoleOpen((open) => !open)}
          >
            Console
          </button>
          <button
            type="button"
            className="sf-console-btn"
            aria-expanded={rulesOpen}
            ref={rulesToggleRef}
            onClick={(): void => setRulesOpen((open) => !open)}
          >
            Rules
          </button>
        </div>
      </header>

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
                  <pre>{formatRunReport(stats)}</pre>
                  <div className="sf-run-report-actions">
                    <button
                      type="button"
                      className="sf-console-btn"
                      onClick={copyRunReport}
                    >
                      {reportCopied ? "Copied" : "Copy report"}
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
                  <span className="sf-rules-desc">Coin: worth 10 score.</span>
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
          </div>
        </div>
      ) : null}
    </div>
  );
}
