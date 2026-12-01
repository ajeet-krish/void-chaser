"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { TEXTURE_MANIFEST } from "../game/system";
import { loadDiscoveries } from "../game/store";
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
`;

function formatKm(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export default function StarfarerApp() {
  const [consoleOpen, setConsoleOpen] = useState(false);

  useEffect(() => {
    loadDiscoveries();
  }, []);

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
          <span className="sf-chip sf-chip-constant">
            <span className="sf-chip-value">PHYSICS RK4 WASM</span>
          </span>
          <button
            type="button"
            className="sf-console-btn"
            aria-expanded={consoleOpen}
            onClick={(): void => setConsoleOpen((open) => !open)}
          >
            Console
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
    </div>
  );
}
