"use client";

import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { TEXTURE_MANIFEST } from "../game/system";

interface InfoModalProps {
  onClose: () => void;
}

type InfoTab = "about" | "contributions" | "limitations" | "credits";

const STYLES = `
.vc-info-overlay {
  position: fixed;
  inset: 0;
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(4, 6, 14, 0.78);
  backdrop-filter: blur(8px);
}
.vc-info-dialog {
  width: min(580px, 100%);
  max-height: min(84vh, 680px);
  display: flex;
  flex-direction: column;
  background: rgba(7, 11, 20, 0.94);
  border: 1px solid rgba(139, 233, 253, 0.28);
  border-radius: 6px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
  color: #f2f6ff;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  overflow: hidden;
}
.vc-info-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 12px;
  border-bottom: 1px solid rgba(138, 148, 166, 0.22);
}
.vc-info-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: #59e0ff;
}
.vc-info-close {
  min-height: 36px;
  padding: 0 12px;
  background: transparent;
  border: 1px solid rgba(138, 148, 166, 0.35);
  border-radius: 3px;
  color: #8fa0be;
  font-family: inherit;
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
}
.vc-info-close:hover {
  border-color: #59e0ff;
  color: #59e0ff;
}
.vc-info-tabs {
  display: flex;
  gap: 4px;
  padding: 10px 20px 0;
  border-bottom: 1px solid rgba(138, 148, 166, 0.2);
  overflow-x: auto;
}
.vc-info-tab {
  min-height: 36px;
  padding: 0 12px;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #8fa0be;
  font-family: inherit;
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  white-space: nowrap;
}
.vc-info-tab[aria-selected="true"] {
  color: #59e0ff;
  border-bottom-color: #59e0ff;
}
.vc-info-body {
  padding: 18px 20px 22px;
  overflow-y: auto;
  font-size: 12px;
  line-height: 1.65;
  color: #d6deee;
}
.vc-info-h {
  margin: 0 0 8px;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #59e0ff;
}
.vc-info-p {
  margin: 0 0 14px;
}
.vc-info-list {
  margin: 0 0 14px;
  padding-left: 18px;
  display: grid;
  gap: 8px;
}
.vc-info-grid {
  display: grid;
  gap: 8px;
  margin-top: 8px;
}
.vc-info-row {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  gap: 10px;
  padding: 8px 10px;
  background: rgba(138, 148, 166, 0.06);
  border: 1px solid rgba(138, 148, 166, 0.16);
  border-radius: 3px;
}
.vc-info-k {
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #8be9fd;
}
.vc-info-v {
  font-size: 11.5px;
  color: #f2f6ff;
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
    <div className="vc-info-overlay" onClick={onClose} onKeyDown={handleKeyDown}>
      <style>{STYLES}</style>
      <div
        className="vc-info-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="About Void Chaser"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="vc-info-head">
          <h2 className="vc-info-title">Void Chaser Brief</h2>
          <button type="button" className="vc-info-close" autoFocus onClick={onClose}>
            Close
          </button>
        </header>

        <nav className="vc-info-tabs" role="tablist" aria-label="Information sections">
          {(
            [
              ["about", "About"],
              ["contributions", "Contributions"],
              ["limitations", "Limitations"],
              ["credits", "Credits"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className="vc-info-tab"
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="vc-info-body">
          {tab === "about" && (
            <>
              <h3 className="vc-info-h">The Problem</h3>
              <p className="vc-info-p">
                Browser 3D games often suffer from heavy asset downloads, unfair RNG obstacle walls,
                opaque simulation claims, and throwaway AI sidebars that ignore what is happening in
                the game.
              </p>
              <h3 className="vc-info-h">Void Chaser Solution</h3>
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
              <h3 className="vc-info-h">Santai Hackathon Contributions</h3>
              <ul className="vc-info-list">
                <li>
                  <strong>Run-Aware Flight Director</strong>: Combines Santai Agent 466 / KB 835
                  guidance with automatic post-run tactical debriefs and 3 live-tracked bounties.
                </li>
                <li>
                  <strong>Deterministic Pure-TS Simulation</strong>: Zero-allocation runner,
                  mulberry32 obstacle stream, swept collision, near-miss detection, and crystal
                  combo multipliers.
                </li>
                <li>
                  <strong>Signature Fleet & Audio</strong>: 7 Blender-exported GLB ships with unique
                  gameplay traits paired with procedural Web Audio API sound effects.
                </li>
                <li>
                  <strong>Global Arcade Leaderboard & MCP Bridge</strong>: Shared Top 10 history via{" "}
                  <code>/api/leaderboard</code> plus a 9-tool MCP server at <code>/api/mcp</code>{" "}
                  with <code>verify_kernel</code> analytic verification.
                </li>
              </ul>
            </>
          )}

          {tab === "limitations" && (
            <>
              <h3 className="vc-info-h">Honest Simulation Boundaries</h3>
              <ul className="vc-info-list">
                <li>
                  <strong>Arcade Kinematics</strong>: Forward flight uses arcade corridor units
                  (<code>UNITS_PER_KM = 1</code>), not orbital mechanics. The Rust/TS RK4 physics
                  kernel is retained for <code>verify_kernel</code> honesty checks, not the run loop.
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
              <h3 className="vc-info-h">Assets &amp; Attributions</h3>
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
