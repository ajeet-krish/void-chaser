"use client";

import { useEffect } from "react";

interface VerdictPanelProps {
  open: boolean;
  verdict: { head: string; detail: string; state: string } | null;
  debrief: string;
  onClose: () => void;
}

export default function VerdictPanel({ open, verdict, debrief, onClose }: VerdictPanelProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div
      id="result-overlay"
      className="result-overlay"
      hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-labelledby="verdict-head"
    >
      <button
        id="close-result"
        className="overlay-close"
        type="button"
        onClick={onClose}
        aria-label="Close result"
      >
        ×
      </button>
      <div
        id="verdict"
        className="verdict"
        hidden={!verdict}
        data-state={verdict?.state}
        aria-live="polite"
      >
        <h2 id="verdict-head">{verdict?.head}</h2>
        <p id="verdict-detail">{verdict?.detail}</p>
      </div>
      <div id="debrief" className="debrief" hidden={!debrief}>
        <div className="debrief-label">Flight Director debrief</div>
        <p id="debrief-text">{debrief}</p>
      </div>
    </div>
  );
}
