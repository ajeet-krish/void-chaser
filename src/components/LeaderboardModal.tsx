"use client";

import { useCallback, useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { fetchGlobalBoard, loadBoard } from "../game/leaderboard";
import { SHIP_FLEET } from "../game/ship-select";
import { playUiClickSfx, playUiHoverSfx } from "../game/sfx";
import type { LeaderboardEntry } from "../game/types";

interface LeaderboardModalProps {
  onClose: () => void;
}

const STYLES = `
.vc-lb-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.vc-lb-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: rgba(89, 224, 255, 0.08);
  border: 1px solid rgba(89, 224, 255, 0.28);
  clip-path: var(--vc-chamfer-sm);
  font-family: var(--font-display);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--vc-cyan);
}
.vc-lb-badge[data-source="local"] {
  border-color: rgba(255, 180, 60, 0.4);
  color: var(--vc-amber);
  background: rgba(255, 180, 60, 0.08);
}
.vc-lb-table {
  display: grid;
  gap: 6px;
}
.vc-lb-row {
  display: grid;
  grid-template-columns: 38px minmax(0, 1.1fr) minmax(0, 1fr) 84px;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: rgba(4, 8, 18, 0.72);
  border: 1px solid rgba(138, 148, 166, 0.18);
  clip-path: var(--vc-chamfer-sm);
}
.vc-lb-row.is-top {
  border-color: rgba(255, 180, 60, 0.48);
  background: rgba(255, 180, 60, 0.06);
}
.vc-lb-skeleton-row {
  height: 44px;
}
.vc-lb-row.is-head {
  padding: 2px 10px 4px;
  background: transparent;
  border: none;
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--vc-muted);
}
.vc-lb-rank {
  font-size: 11px;
  font-weight: 700;
  color: var(--vc-muted);
  font-variant-numeric: tabular-nums;
}
.vc-lb-row.is-top .vc-lb-rank {
  color: var(--vc-amber);
}
.vc-lb-pilot {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.vc-lb-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--vc-ink);
  text-transform: uppercase;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vc-lb-date {
  font-size: 9.5px;
  color: var(--vc-muted);
  font-variant-numeric: tabular-nums;
}
.vc-lb-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.vc-lb-ship {
  font-size: 10.5px;
  color: #cfe0f5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vc-lb-galaxy {
  font-size: 9.5px;
  color: var(--vc-cyan);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vc-lb-score {
  text-align: right;
  font-size: 13px;
  font-weight: 700;
  color: var(--vc-ink);
  font-variant-numeric: tabular-nums;
}
.vc-lb-empty {
  margin: 12px 0;
  padding: 18px 14px;
  text-align: center;
  background: rgba(4, 8, 18, 0.68);
  border: 1px solid var(--vc-line-soft);
  border-radius: 3px;
  color: var(--vc-muted);
}
@media (max-width: 540px) {
  .vc-lb-row {
    grid-template-columns: 28px minmax(0, 1fr) 74px;
  }
  .vc-lb-meta {
    display: none;
  }
}
`;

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

function shipNameFor(shipId?: string): string {
  if (!shipId) return "Standard Vessel";
  return SHIP_FLEET.find((s) => s.id === shipId)?.name ?? shipId;
}

function shortDate(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export default function LeaderboardModal({ onClose }: LeaderboardModalProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>(() => loadBoard());
  const [source, setSource] = useState<"global" | "local">("local");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchGlobalBoard();
      setEntries(res.entries);
      setSource(res.source);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
        aria-label="Global Leaderboard"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="vc-modal-head">
          <h2 className="vc-modal-title">GLOBAL LEADERBOARD (TOP 10)</h2>
          <button
            type="button"
            className="vc-modal-close"
            aria-label="Close Leaderboard"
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

        <div className="vc-modal-body">
          <div className="vc-lb-bar">
            <span className="vc-lb-badge" data-source={source}>
              {source === "global" ? "GLOBAL ARCHIVE" : "LOCAL FALLBACK"}
            </span>
            <button
              type="button"
              className="vc-modal-btn"
              onMouseEnter={() => playUiHoverSfx()}
              onClick={() => {
                playUiClickSfx();
                void refresh();
              }}
              disabled={loading}
            >
              {loading ? "SYNCING..." : "REFRESH"}
            </button>
          </div>

          {loading && entries.length === 0 ? (
            <div className="vc-lb-table" aria-label="Loading leaderboard">
              {Array.from({ length: 5 }, (_, idx) => (
                <div key={idx} className="vc-skeleton vc-lb-skeleton-row" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <p className="vc-lb-empty">
              No runs recorded yet. Launch a flight and claim the #1 slot.
            </p>
          ) : (
            <div className="vc-lb-table" role="table" aria-label="Top 10 pilots">
              <div className="vc-lb-row is-head" role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">Pilot</span>
                <span className="vc-lb-meta" role="columnheader">Vessel / Sector</span>
                <span style={{ textAlign: "right" }} role="columnheader">Score</span>
              </div>
              {entries.map((entry, idx) => (
                <div
                  key={entry.id ?? `${entry.name}-${idx}`}
                  className={`vc-lb-row${idx === 0 ? " is-top" : ""}`}
                  role="row"
                >
                  <span className="vc-lb-rank" role="cell">#{idx + 1}</span>
                  <div className="vc-lb-pilot" role="cell">
                    <span className="vc-lb-name">{entry.name}</span>
                    <span className="vc-lb-date">{shortDate(entry.date)}</span>
                  </div>
                  <div className="vc-lb-meta" role="cell">
                    <span className="vc-lb-ship">{shipNameFor(entry.shipId)}</span>
                    <span className="vc-lb-galaxy">{entry.galaxy ?? "Violet Drift"}</span>
                  </div>
                  <span className="vc-lb-score" role="cell">{groupThin(entry.score)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
