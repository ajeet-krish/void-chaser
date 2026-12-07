"use client";

import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { TEXTURE_MANIFEST } from "../game/system";
import { playUiClickSfx, playUiHoverSfx } from "../game/sfx";

interface InfoModalProps {
  onClose: () => void;
}

type InfoTab = "about" | "contributions" | "limitations" | "credits";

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
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 10px;
  padding: 7px 10px;
  background: rgba(4, 8, 18, 0.72);
  border: 1px solid rgba(138, 148, 166, 0.18);
  clip-path: var(--vc-chamfer-sm);
}
.vc-info-k {
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--vc-cyan);
}
.vc-info-v {
  font-size: 11px;
  color: var(--vc-ink);
  overflow-wrap: anywhere;
}
`;

export default function InfoModal({ onClose }: InfoModalProps) {
  const [tab, setTab] = useState<InfoTab>("about");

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
          <h2 className="vc-modal-title">VOID CHASER BRIEF</h2>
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

        <nav className="vc-modal-tabs" role="tablist" aria-label="Information sections">
          {(
            [
              ["about", "About"],
              ["contributions", "Features"],
              ["limitations", "Boundaries"],
              ["credits", "Credits"],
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
          {tab === "about" && (
            <>
              <h3 className="vc-modal-section-title">The Problem</h3>
              <p className="vc-info-p">
                Browser 3D games often suffer from heavy asset downloads, unfair RNG obstacle walls,
                opaque simulation claims, and throwaway AI sidebars that ignore what is happening in
                the game.
              </p>
              <h3 className="vc-modal-section-title">Void Chaser Solution</h3>
              <p className="vc-info-p">
                Void Chaser is a zero-install WebGL endless space dash powered by a deterministic
                seeded stream with provable passability invariants, swept sphere collision, signature
                ship traits, procedural Web Audio SFX, a Global Top 10 arcade leaderboard, and a
                run-aware Flight Director with live bounties and post-run tactical debriefs.
              </p>
            </>
          )}

          {tab === "contributions" && (
            <>
              <h3 className="vc-modal-section-title">Santai Hackathon Highlights</h3>
              <ul className="vc-info-list">
                <li>
                  <strong>Run-Aware Flight Director</strong>: Combines Santai Agent 466 / KB 835
                  guidance with automatic post-run S/A/B/C tactical debriefs and 3 live-tracked
                  bounties.
                </li>
                <li>
                  <strong>Deterministic Pure-TS Simulation</strong>: Zero-allocation runner,
                  mulberry32 obstacle stream, swept collision, near-miss detection, and 2x to 4x
                  crystal combo multipliers.
                </li>
                <li>
                  <strong>Signature Fleet &amp; Audio</strong>: 7 Blender-exported GLB ships with
                  unique gameplay traits paired with procedural Web Audio API sound effects.
                </li>
                <li>
                  <strong>Global Arcade Leaderboard &amp; MCP Bridge</strong>: Shared Top 10
                  history via <code>/api/leaderboard</code> plus a 6-tool game MCP server at{" "}
                  <code>/api/mcp</code>.
                </li>
              </ul>
            </>
          )}

          {tab === "limitations" && (
            <>
              <h3 className="vc-modal-section-title">Honest Simulation Boundaries</h3>
              <ul className="vc-info-list">
                <li>
                  <strong>Arcade Kinematics</strong>: Forward flight uses arcade corridor units
                  (<code>UNITS_PER_KM = 1</code>), not orbital mechanics.
                </li>
                <li>
                  <strong>Decorative Catalog</strong>: Planets drifting past are round-robinned
                  visuals from the solar catalog and never collide.
                </li>
                <li>
                  <strong>Pre-Generated Agent Corpus</strong>: Flight Director Q&amp;A uses a
                  grounded KB 835 corpus plus local telemetry analysis so no runtime API key is
                  required.
                </li>
                <li>
                  <strong>Zero-Dependency Leaderboard</strong>: Global Top 10 persists to server
                  JSON storage with automatic browser <code>localStorage</code> fallback.
                </li>
              </ul>
            </>
          )}

          {tab === "credits" && (
            <>
              <h3 className="vc-modal-section-title">Assets &amp; Attributions</h3>
              <p className="vc-info-p">
                Stage skies: NASA/ESA Hubble Space Telescope imagery (public domain / CC BY 4.0).
                Ships: Liz Reddington (2 models) and T-65 X-Wing by Ti Kawamoto (CC-BY via Poly
                Pizza). Soundtrack: Cyberpunk by Monume.
              </p>
              <div className="vc-info-grid">
                {TEXTURE_MANIFEST.map((entry) => (
                  <div key={entry.key} className="vc-info-row">
                    <span className="vc-info-k">{entry.key}</span>
                    <span className="vc-info-v">
                      {entry.credit} ({entry.license})
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
