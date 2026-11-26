"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { BODIES, TEXTURE_MANIFEST } from "../game/system";
import {
  useGame,
  gameStore,
  warpTo,
  setAssist,
  loadDiscoveries,
  logEvent,
} from "../game/store";
import FlightDirector from "./FlightDirector";

const SolarSystemCanvas = dynamic(
  () => import("../scene/SolarSystemCanvas"),
  { ssr: false },
);

const EARTH_RADIUS_KM = 6371;

function formatKm(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

function formatWhole(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Math.round(value).toLocaleString("en-US");
}

function formatWarp(warp: number): string {
  if (!Number.isFinite(warp)) return "1x";
  if (warp >= 1000) return `${Math.round(warp / 1000)}kx`;
  if (warp >= 100) return `${Math.round(warp)}x`;
  return `${Math.round(warp * 10) / 10}x`;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== "string") return false;
  const tag = element.tagName.toUpperCase();
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    element.isContentEditable === true
  );
}

export default function StarfarerApp() {
  const snapshot = useGame();
  const [reticleLabel, setReticleLabel] = useState<string | null>(null);
  const [hintsOpen, setHintsOpen] = useState(true);
  const [freeCamera, setFreeCamera] = useState(false);

  useEffect(() => {
    loadDiscoveries();
  }, []);

  useEffect(() => {
    const setThrottle = (value: number): void => {
      const current = gameStore.get();
      gameStore.set({ ship: { ...current.ship, throttle: value } });
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target)) return;
      switch (event.code) {
        case "KeyW":
          setThrottle(0.7);
          setAssist("prograde");
          logEvent("scan", "Prograde burn", "Throttle 70 percent");
          break;
        case "KeyS":
          setThrottle(0.7);
          setAssist("retrograde");
          logEvent("scan", "Retrograde burn", "Throttle 70 percent");
          break;
        case "KeyA":
        case "KeyD":
          setThrottle(0);
          setAssist("none");
          break;
        case "KeyR": {
          const target = gameStore.get().targetId;
          warpTo(target ?? "mars");
          break;
        }
        case "KeyC":
          setFreeCamera((v) => !v);
          logEvent(
            "scan",
            freeCamera ? "Ship camera" : "Free camera",
            "Key C",
          );
          break;
        case "Escape":
          setThrottle(0);
          break;
        default:
          break;
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      switch (event.code) {
        case "KeyW":
        case "KeyS":
          setThrottle(0);
          logEvent("scan", "Burn ended", "Coasting");
          break;
        case "KeyA":
        case "KeyD":
          setThrottle(0);
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [freeCamera]);

  const ship = snapshot.ship;
  const speedKms = Math.hypot(ship.velKms[0], ship.velKms[1], ship.velKms[2]);
  const distanceKm = Math.hypot(ship.posKm[0], ship.posKm[1], ship.posKm[2]);
  const altitudeKm = distanceKm - EARTH_RADIUS_KM;
  const fuelKg = ship.fuelKg;
  const fuelFraction =
    ship.massKg > 0 ? Math.min(1, Math.max(0, fuelKg / ship.massKg)) : 0;
  const targetLabel = snapshot.targetId ?? "none";

  return (
    <div className="sf-app">
      <header className="sf-topbar">
        <div className="sf-brand-block">
          <h1 className="sf-brand">STARFARER</h1>
          <p className="sf-tagline">
            A solar system you can fly, with an AI flight director
          </p>
        </div>
        <div className="sf-chips">
          <span className="sf-chip">
            <span className="sf-chip-label">TARGET</span>
            <span className="sf-chip-value">{targetLabel}</span>
          </span>
          <span className="sf-chip">
            <span className="sf-chip-label">MODE</span>
            <span className="sf-chip-value">{snapshot.mode}</span>
          </span>
          <span className="sf-chip">
            <span className="sf-chip-label">WARP</span>
            <span className="sf-chip-value">{formatWarp(snapshot.warp)}</span>
          </span>
          <span className="sf-chip">
            <span className="sf-chip-label">CAM</span>
            <span className="sf-chip-value">
              {freeCamera ? "FREE" : "SHIP"}
            </span>
          </span>
          <span className="sf-chip">
            <span className="sf-chip-label">THRUST</span>
            <span className="sf-chip-value">
              {Math.round(snapshot.ship.throttle * 100)}%
            </span>
          </span>
          <span className="sf-chip sf-chip-constant">
            <span className="sf-chip-value">PHYSICS RK4 WASM</span>
          </span>
        </div>
      </header>

      <div className="sf-shell">
        <nav className="sf-nav" aria-label="Destinations and flight controls">
          <section
            className="sf-section"
            aria-labelledby="sf-destinations-heading"
          >
            <h2 className="sf-section-title" id="sf-destinations-heading">
              DESTINATIONS
            </h2>
            <ul className="sf-body-list">
              {BODIES.map((body) => {
                const isCurrent = body.id === snapshot.targetId;
                return (
                  <li
                    key={body.id}
                    className={
                      isCurrent ? "sf-body-row is-current" : "sf-body-row"
                    }
                  >
                    <div className="sf-body-info">
                      <span className="sf-body-name">{body.name}</span>
                      <span className="sf-body-meta">
                        {body.kind.toUpperCase()} · {formatKm(body.radiusKm)} km
                      </span>
                    </div>
                    <button
                      type="button"
                      className="sf-warp-btn"
                      onClick={(): void => warpTo(body.id)}
                      aria-label={`Warp to ${body.name}`}
                      aria-pressed={isCurrent}
                    >
                      WARP
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="sf-section" aria-labelledby="sf-assist-heading">
            <h2 className="sf-section-title" id="sf-assist-heading">
              FLIGHT ASSIST
            </h2>
            <div
              className="sf-assist-row"
              role="group"
              aria-label="Flight assist mode"
            >
              <button
                type="button"
                className="sf-assist-btn"
                aria-pressed={snapshot.assist === "prograde"}
                onClick={(): void => setAssist("prograde")}
              >
                PROGRADE
              </button>
              <button
                type="button"
                className="sf-assist-btn"
                aria-pressed={snapshot.assist === "retrograde"}
                onClick={(): void => setAssist("retrograde")}
              >
                RETROGRADE
              </button>
              <button
                type="button"
                className="sf-assist-btn"
                aria-pressed={snapshot.assist === "none"}
                onClick={(): void => setAssist("none")}
              >
                COAST
              </button>
              <button
                type="button"
                className="sf-assist-btn"
                aria-pressed={freeCamera}
                onClick={(): void => setFreeCamera((v) => !v)}
              >
                {freeCamera ? "SHIP CAM" : "FREE CAM"}
              </button>
            </div>
          </section>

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
        </nav>

        <main className="sf-center">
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
            {snapshot.mode === "warp" ? (
              <div className="sf-banner sf-warp-banner" role="status">
                WARP: time compression along a computed ballistic arc
              </div>
            ) : null}
            {hintsOpen ? (
              <div className="sf-hint">
                <p className="sf-hint-text">
                  Fly with W and S. Turn with A and D. Space to climb, Shift to
                  descend. C toggles free camera to look around. R warps to your
                  target.
                </p>
                <button
                  type="button"
                  className="sf-hint-action"
                  onClick={(): void => setHintsOpen(false)}
                >
                  GOT IT
                </button>
              </div>
            ) : null}
          </div>

          <section className="sf-telemetry" aria-label="Telemetry">
            <div className="sf-readout">
              <span className="sf-readout-label">SPEED km/s</span>
              <span className="sf-readout-value">{speedKms.toFixed(2)}</span>
            </div>
            <div className="sf-readout">
              <span className="sf-readout-label">ALTITUDE km</span>
              <span className="sf-readout-value">{altitudeKm.toFixed(1)}</span>
            </div>
            <div className="sf-readout">
              <span className="sf-readout-label">FUEL kg</span>
              <span className="sf-readout-value">{formatWhole(fuelKg)}</span>
            </div>
            <div className="sf-readout">
              <span className="sf-readout-label">TARGET id</span>
              <span className="sf-readout-value">{targetLabel}</span>
            </div>
            <div
              className="sf-fuel-track"
              role="img"
              aria-label={`Fuel at ${Math.round(fuelFraction * 100)} percent`}
            >
              <div
                className="sf-fuel-fill"
                style={{ width: `${(fuelFraction * 100).toFixed(1)}%` }}
              />
            </div>
          </section>
        </main>

        <aside className="sf-director-wrap" aria-label="Flight Director">
          <FlightDirector />
        </aside>
      </div>
    </div>
  );
}
