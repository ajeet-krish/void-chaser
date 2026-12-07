"use client";

import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { SHIP_FLEET } from "../game/ship-select";
import { STAGE_CATALOG } from "../game/stages";
import { playUiClickSfx, playUiHoverSfx } from "../game/sfx";

interface InfoModalProps {
  onClose: () => void;
}

type InfoTab = "overview" | "howto" | "fleet";

const STYLES = `
.vc-info-p {
  margin: 0;
}
.vc-info-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 8px;
}
.vc-info-grid {
  display: grid;
  gap: 6px;
}
.vc-info-row {
  display: grid;
  grid-template-columns: 126px minmax(0, 1fr);
  gap: 10px;
  padding: 7px 10px;
  background: rgba(4, 8, 18, 0.72);
  border: 1px solid rgba(89, 224, 255, 0.16);
  border-radius: 2px;
}
.vc-info-k {
  font-family: var(--font-display);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--vc-cyan);
}
.vc-info-v {
  font-size: 11px;
  color: var(--vc-ink);
  overflow-wrap: anywhere;
}
.vc-info-credits {
  padding: 10px 14px;
  border-top: 1px solid var(--vc-line-soft);
  background: rgba(3, 6, 14, 0.72);
  font-size: 10px;
  line-height: 1.5;
  color: var(--vc-muted);
}
.vc-info-credits strong {
  color: var(--vc-ice);
  font-weight: 600;
}
`;

export default function InfoModal({ onClose }: InfoModalProps) {
  const [tab, setTab] = useState<InfoTab>("overview");

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div className="vc-modal-overlay" onClick={onClose} onKeyDown={handleKeyDown}>
      <style>{STYLES}</style>
      <div
        className="vc-modal"
        role="dialog"
        aria-modal="true"
        aria-label="About Void Chaser"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="vc-modal-head">
          <h2 className="vc-modal-title">PILOT BRIEFING</h2>
          <button
            type="button"
            className="vc-modal-close"
            aria-label="Close Info"
            autoFocus
            onMouseEnter={() => playUiHoverSfx()}
            onClick={() => {
              playUiClickSfx();
              onClose();
            }}
          >
            ×
          </button>
        </header>

        <nav className="vc-modal-tabs" role="tablist" aria-label="Briefing sections">
          {(
            [
              ["overview", "Overview"],
              ["howto", "How to Play"],
              ["fleet", "Fleet & Galaxies"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className="vc-modal-tab"
              onMouseEnter={() => playUiHoverSfx()}
              onClick={() => {
                playUiClickSfx();
                setTab(id);
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="vc-modal-body">
          {tab === "overview" && (
            <>
              <h3 className="vc-modal-section-title">The Mission</h3>
              <p className="vc-info-p">
                Void Chaser is a high-speed 3D space runner. Pilot your starfighter through a
                deep-space asteroid corridor, dodge incoming hazards, and push as far as you can
                across 8 galaxies up to 20,000 km and beyond.
              </p>
              <h3 className="vc-modal-section-title">Core Loop &amp; Objective</h3>
              <ul className="vc-info-list">
                <li>
                  <strong>Survive &amp; Accelerate</strong>: Your speed climbs continuously through
                  each sector. Every run starts with 3 hull points and 1 energy shield.
                </li>
                <li>
                  <strong>Chain Combos &amp; Grazes</strong>: Collect crystals in quick succession
                  for 2x to 4x multipliers, and skim close past hazards for Near Miss bonus points.
                </li>
                <li>
                  <strong>Complete Live Bounties</strong>: Track 3 active bounties on your left
                  visor for instant score bonuses mid-flight.
                </li>
                <li>
                  <strong>Review &amp; Climb</strong>: Check your S/A/B/C Tactical Debrief in the
                  Flight Director menu after each run and claim a spot on the Global Top 10 board.
                </li>
              </ul>
            </>
          )}

          {tab === "howto" && (
            <>
              <h3 className="vc-modal-section-title">Flight Controls</h3>
              <div className="vc-info-grid">
                <div className="vc-info-row">
                  <span className="vc-info-k">WASD / Arrows</span>
                  <span className="vc-info-v">Steer in flight, or cycle ships on the title screen</span>
                </div>
                <div className="vc-info-row">
                  <span className="vc-info-k">Space</span>
                  <span className="vc-info-v">Launch flight from the title screen</span>
                </div>
                <div className="vc-info-row">
                  <span className="vc-info-k">R</span>
                  <span className="vc-info-v">Instant restart after crash or mid-run</span>
                </div>
                <div className="vc-info-row">
                  <span className="vc-info-k">Esc / P</span>
                  <span className="vc-info-v">Pause flight and open settings</span>
                </div>
              </div>

              <h3 className="vc-modal-section-title">Pickups &amp; Hazards</h3>
              <ul className="vc-info-list">
                <li>
                  <strong>Blue Crystals</strong>: Worth 10 base points. Grab another within 2.5s to
                  build up to a 4x combo streak.
                </li>
                <li>
                  <strong>Shield Ring</strong>: Recharges your protective shield so your next
                  collision deals zero hull damage.
                </li>
                <li>
                  <strong>Violet Slow-Mo</strong>: Slows forward corridor speed to 0.45x for 3.5s
                  to thread tight asteroid clusters.
                </li>
                <li>
                  <strong>Green Repair Cell</strong>: Restores 1 hull point when your ship is
                  damaged.
                </li>
                <li>
                  <strong>Asteroids, Satellites &amp; Debris</strong>: Cost 1 hull point on direct
                  hit (if unshielded), or award +25 Near Miss points when grazed closely.
                </li>
              </ul>
            </>
          )}

          {tab === "fleet" && (
            <>
              <h3 className="vc-modal-section-title">Selectable Fleet</h3>
              <div className="vc-info-grid">
                {SHIP_FLEET.map((vessel) => (
                  <div key={vessel.id} className="vc-info-row">
                    <span className="vc-info-k">{vessel.name}</span>
                    <span className="vc-info-v">
                      <strong>{vessel.trait.label}</strong>: {vessel.trait.summary}
                    </span>
                  </div>
                ))}
              </div>

              <h3 className="vc-modal-section-title">Galaxy Sectors</h3>
              <div className="vc-info-grid">
                {STAGE_CATALOG.map((stage) => (
                  <div key={stage.id} className="vc-info-row">
                    <span className="vc-info-k">
                      {`${stage.milestoneDistance.toLocaleString("en-US")} km`}
                    </span>
                    <span className="vc-info-v">{stage.name}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <footer className="vc-info-credits">
          <strong>Credits:</strong> Skies by NASA/ESA Hubble Space Telescope (CC BY 4.0). Fleet
          models by Liz Reddington &amp; Ti Kawamoto (CC-BY via Poly Pizza). Soundtrack: Cyberpunk by
          Monume.
        </footer>
      </div>
    </div>
  );
}
