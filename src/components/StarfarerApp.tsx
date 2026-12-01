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
  .sf-shell.sf-shell--console-closed {
    grid-template-columns: 230px minmax(0, 1fr);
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
`;

function formatKm(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export default function StarfarerApp() {
  const [reticleLabel, setReticleLabel] = useState<string | null>(null);
  const [freeCamera, setFreeCamera] = useState(false);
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
        <aside className="sf-nav" aria-label="Data and credits">
          <details className="sf-credits">
            <summary className="sf-credits-summary">DATA AND CREDITS</summary>
            <ul className="sf-credits-list">
              {TEXTURE_MANIFEST.map((entry) => (
                <li key={entry.key} className="sf-credits-item">
                  <span className="sf-credits-key">{entry.key}</span>
                  <span className="sf-credits-credit">{entry.credit}</span>
                  <span className="sf-credits-license">{entry.license}</span>
                </li>
              ))}
            </ul>
            <p className="sf-boundaries">
              Real kernel and real TLE satellites, staged log distance
              compression, warp as time compression, point mass bodies,
              procedural debris.
            </p>
          </details>
        </aside>

        <main
          className="sf-center"
          style={{ gridTemplateRows: "minmax(0, 1fr)" }}
        >
          <div className="sf-viewport" aria-label="Solar system viewport">
            <SolarSystemCanvas
              freeCamera={freeCamera}
              onSelectObject={(label: string | null): void =>
                setReticleLabel(label)
              }
            />
            {reticleLabel ? (
              <div className="sf-reticle-label">{reticleLabel}</div>
            ) : null}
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
          </aside>
        ) : null}
      </div>
    </div>
  );
}
