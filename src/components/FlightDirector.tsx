"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  BAKED_ANSWERS,
  DIRECTOR_META,
  FALLBACK_ANSWER,
  findAnswer,
} from "../game/director-data";
import {
  bountiesSnapshot,
  rotateBounties,
  subscribeBounties,
} from "../game/bounties";
import { lastRun, formatRunReport } from "../game/run-stats";
import { formatDebriefText, generateTacticalDebrief } from "../game/debrief";
import { mainRunner } from "../game/runner";
import { STAGE_CATALOG } from "../game/stages";
import { scoreFor } from "../game/score";
import { loadBoard } from "../game/leaderboard";
import { feedbackSnapshot, subscribeFeedback } from "../game/feedback";
import { playUiClickSfx, playUiHoverSfx, playUiToggleSfx } from "../game/sfx";
import type { TacticalDebrief } from "../game/types";

export type DirectorTab = "debrief" | "bounties" | "comms";

interface FlightDirectorProps {
  open: boolean;
  activeTab: DirectorTab;
  onTabChange: (tab: DirectorTab) => void;
  onOpen: (tab?: DirectorTab) => void;
  onClose: () => void;
}

type DirectorMessage = {
  id: number;
  role: "player" | "director";
  text: string;
};

const SUGGESTIONS = [
  "How do I play?",
  "What do the pickups do?",
  "How do combos work?",
  "Tips and ship traits?",
];

const STYLES = `
.jf-root {
  --jf-cyan: #59e0ff;
  --jf-ice: #92d1e6;
  --jf-amber: #ffb43c;
  --jf-green: #50fa7b;
  --jf-purple: #b06aff;
  --jf-ink: #f2f6ff;
  --jf-muted: #8a94a6;
  --jf-glass: rgba(5, 11, 24, 0.56);
  --jf-glass-deep: rgba(6, 12, 26, 0.84);
  --jf-line: rgba(89, 224, 255, 0.28);
  --jf-line-soft: rgba(89, 224, 255, 0.14);
  font-family: var(--font-mono);
  color: var(--jf-ink);
}

/* Reactive JARVIS Cockpit Corner Reticles */
.jf-visor-corners {
  position: fixed;
  inset: 10px;
  z-index: 4;
  pointer-events: none;
  transition: inset 200ms var(--vc-ease-snap);
}
.jf-visor-corners[data-boost="high"] {
  inset: 15px;
}
.jf-corner {
  position: absolute;
  width: 24px;
  height: 24px;
  border-color: rgba(89, 224, 255, 0.28);
  border-style: solid;
  transition: border-color 180ms ease, width 180ms var(--vc-ease-snap), height 180ms var(--vc-ease-snap);
}
.jf-visor-corners[data-boost="high"] .jf-corner {
  border-color: rgba(89, 224, 255, 0.56);
  width: 28px;
  height: 28px;
}
.jf-visor-corners[data-alert="critical"] .jf-corner {
  border-color: rgba(255, 59, 92, 0.78);
}
.jf-corner.tl { top: 0; left: 0; border-width: 1px 0 0 1px; }
.jf-corner.tr { top: 0; right: 0; border-width: 1px 1px 0 0; }
.jf-corner.bl { bottom: 0; left: 0; border-width: 0 0 1px 1px; }
.jf-corner.br { bottom: 0; right: 0; border-width: 0 1px 1px 0; }

/* Top-left compact holographic bounties and status visor */
.jf-mini-hud {
  position: fixed;
  left: 20px;
  top: 118px;
  bottom: auto;
  z-index: 6;
  width: 248px;
  padding: 9px 11px;
  background-color: rgba(6, 11, 22, 0.84);
  background-image: var(--vc-frame-ticks), var(--vc-dither-bg);
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat;
  border: 1px solid var(--jf-line-soft);
  border-radius: 2px;
  pointer-events: none;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38);
}
.jf-mini-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.jf-mini-head.is-open {
  margin-bottom: 8px;
}
.jf-mini-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.jf-mini-brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-display);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--jf-cyan);
}
.jf-arc-spin {
  width: 15px;
  height: 15px;
  animation: jf-rotate 9s linear infinite;
}
@keyframes jf-rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.jf-mini-btn {
  pointer-events: auto;
  padding: 3px 8px;
  min-height: 24px;
  background: rgba(89, 224, 255, 0.08);
  border: 1px solid var(--jf-line);
  border-left: 2px solid var(--jf-cyan);
  border-radius: 2px;
  color: var(--jf-cyan);
  font-family: var(--font-display);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease, transform 100ms var(--vc-ease-snap);
}
.jf-mini-btn:hover {
  background: rgba(89, 224, 255, 0.2);
  border-color: var(--jf-cyan);
}
.jf-mini-btn:active {
  transform: scale(0.96);
}
.jf-mini-toggle {
  pointer-events: auto;
  min-width: 24px;
  min-height: 24px;
  height: 24px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(89, 224, 255, 0.06);
  border: 1px solid var(--jf-line-soft);
  border-radius: 2px;
  color: var(--jf-muted);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: color 140ms ease, border-color 140ms ease, transform 100ms var(--vc-ease-snap);
}
.jf-mini-toggle:hover {
  color: var(--jf-cyan);
  border-color: var(--jf-cyan);
}
.jf-mini-toggle:active {
  transform: scale(0.94);
}
.jf-mini-btn.has-alert {
  border-color: var(--jf-amber);
  color: var(--jf-amber);
  background: rgba(255, 180, 60, 0.12);
}
.jf-mini-ticker {
  margin: 0 0 8px;
  padding: 4px 6px;
  background: rgba(89, 224, 255, 0.06);
  border-left: 2px solid var(--jf-ice);
  font-size: 9.5px;
  line-height: 1.35;
  color: #cfefff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jf-mini-bounties {
  display: grid;
  gap: 6px;
}
.jf-mini-b {
  display: grid;
  gap: 3px;
}
.jf-mini-b-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6px;
  font-size: 10px;
}
.jf-mini-b-name {
  color: #dce7f7;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jf-mini-b.is-done .jf-mini-b-name {
  color: var(--jf-green);
}
.jf-mini-b-val {
  font-size: 9.5px;
  color: var(--jf-muted);
  font-variant-numeric: tabular-nums;
}
.jf-mini-b.is-done .jf-mini-b-val {
  color: var(--jf-green);
}
.jf-mini-bar {
  height: 2px;
  background: rgba(138, 148, 166, 0.22);
  overflow: hidden;
}
.jf-mini-fill {
  height: 100%;
  background: linear-gradient(90deg, #1eb3e6, #59e0ff);
  box-shadow: 0 0 8px rgba(89, 224, 255, 0.6);
  transition: width 160ms ease;
}
.jf-mini-b.is-done .jf-mini-fill {
  background: var(--jf-green);
  box-shadow: 0 0 8px rgba(80, 250, 123, 0.6);
}

/* Top-Right Flight Director Dropdown Panel (below BEST score, zero layout shift) */
.jf-panel {
  position: fixed;
  top: 108px;
  right: 16px;
  bottom: auto;
  z-index: 9;
  width: min(384px, calc(100vw - 32px));
  max-height: min(calc(100vh - 128px), 560px);
  transform-origin: top right;
  display: flex;
  flex-direction: column;
  background-color: rgba(6, 11, 22, 0.9);
  background-image: var(--vc-frame-ticks), var(--vc-dither-bg);
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, repeat;
  backdrop-filter: blur(18px);
  border: 1px solid var(--jf-line);
  border-radius: 2px;
  box-shadow:
    0 20px 60px rgba(0, 0, 0, 0.68),
    0 0 24px rgba(89, 224, 255, 0.1);
  overflow: hidden;
  animation: vc-dropdown-in 190ms var(--vc-ease-snap);
}
.jf-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--jf-line-soft);
  background: rgba(89, 224, 255, 0.05);
}
.jf-panel-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--font-display);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.22em;
  color: var(--jf-cyan);
}
.jf-status-led {
  width: 6px;
  height: 6px;
  background: var(--jf-green);
  box-shadow: 0 0 8px var(--jf-green);
}
.jf-panel-close {
  width: 28px;
  height: 28px;
  min-height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(89, 224, 255, 0.05);
  border: 1px solid var(--jf-line-soft);
  border-radius: 2px;
  color: var(--jf-muted);
  font-family: var(--font-display);
  font-size: 14px;
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease, transform 100ms var(--vc-ease-snap);
}
.jf-panel-close:hover {
  border-color: var(--jf-cyan);
  color: var(--jf-cyan);
}
.jf-panel-close:active {
  transform: scale(0.94);
}
.jf-tabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-bottom: 1px solid var(--jf-line-soft);
  background: rgba(3, 6, 14, 0.55);
}
.jf-tab-indicator {
  position: absolute;
  left: 0;
  bottom: 0;
  width: calc(100% / 3);
  height: 2px;
  background: var(--jf-cyan);
  box-shadow: 0 0 8px rgba(89, 224, 255, 0.7);
  transition: transform 220ms var(--vc-ease-snap);
  pointer-events: none;
}
.jf-tab {
  min-height: 36px;
  padding: 8px 6px;
  background: transparent;
  border: none;
  color: var(--jf-muted);
  font-family: var(--font-display);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  transition: color 140ms ease, background 140ms ease;
}
.jf-tab[aria-selected="true"] {
  color: var(--jf-cyan);
  background: rgba(89, 224, 255, 0.08);
}
.jf-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* Debrief Rank Ring + Spec Table */
.jf-debrief-hero {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  background: rgba(89, 224, 255, 0.05);
  border: 1px solid var(--jf-line-soft);
  border-radius: 3px;
}
.jf-grade-ring {
  position: relative;
  width: 54px;
  height: 54px;
  flex: 0 0 54px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.jf-grade-letter {
  font-size: 22px;
  font-weight: 700;
  color: var(--jf-cyan);
  text-shadow: 0 0 12px rgba(89, 224, 255, 0.65);
}
.jf-grade-letter[data-grade="S"] { color: var(--jf-amber); text-shadow: 0 0 14px rgba(255, 180, 60, 0.7); }
.jf-grade-letter[data-grade="A"] { color: var(--jf-green); text-shadow: 0 0 12px rgba(80, 250, 123, 0.6); }
.jf-debrief-headline {
  margin: 0;
  font-size: 11px;
  line-height: 1.45;
  color: var(--jf-ink);
}
.jf-spec {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.jf-spec-cell {
  padding: 6px 8px;
  background: rgba(4, 8, 18, 0.7);
  border: 1px solid rgba(138, 148, 166, 0.16);
  border-radius: 2px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.jf-spec-k {
  font-size: 8.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--jf-muted);
}
.jf-spec-v {
  font-size: 12px;
  font-weight: 700;
  color: var(--jf-ink);
  font-variant-numeric: tabular-nums;
}
.jf-insights {
  margin: 0;
  padding-left: 16px;
  display: grid;
  gap: 5px;
  font-size: 11px;
  line-height: 1.5;
  color: #d6e4f7;
}
.jf-next-box {
  padding: 7px 9px;
  background: rgba(255, 180, 60, 0.08);
  border-left: 2px solid var(--jf-amber);
  font-size: 10.5px;
  line-height: 1.45;
  color: #ffe2b3;
}
.jf-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.jf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 10px;
  background: rgba(89, 224, 255, 0.07);
  border: 1px solid var(--jf-line);
  border-left: 3px solid var(--jf-cyan);
  border-radius: 2px;
  color: var(--jf-cyan);
  font-family: var(--font-display);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  text-decoration: none;
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease, transform 100ms var(--vc-ease-snap);
}
.jf-btn:hover {
  background: rgba(89, 224, 255, 0.18);
  border-color: var(--jf-cyan);
}
.jf-btn:active {
  transform: scale(0.98);
}

/* Expanded Bounties Tab */
.jf-bounty-card {
  padding: 8px 10px;
  background: rgba(4, 8, 18, 0.68);
  border: 1px solid rgba(138, 148, 166, 0.18);
  border-radius: 3px;
  display: grid;
  gap: 4px;
}
.jf-bounty-card.is-done {
  border-color: rgba(80, 250, 123, 0.45);
}
.jf-bounty-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}
.jf-bounty-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--jf-ink);
}
.jf-bounty-card.is-done .jf-bounty-title { color: var(--jf-green); }
.jf-bounty-reward {
  font-size: 10px;
  font-weight: 700;
  color: var(--jf-amber);
}
.jf-bounty-desc {
  margin: 0;
  font-size: 10px;
  color: var(--jf-muted);
}

/* Comms Q&A Tab */
.jf-msgs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
  padding: 8px;
  background: rgba(3, 6, 14, 0.78);
  border: 1px solid var(--jf-line-soft);
  border-radius: 3px;
}
.jf-msg {
  padding: 6px 8px;
  border-left: 2px solid var(--jf-cyan);
  background: rgba(89, 224, 255, 0.05);
}
.jf-msg[data-role="player"] {
  border-left-color: var(--jf-purple);
  background: rgba(176, 106, 255, 0.07);
}
.jf-msg-who {
  display: block;
  margin-bottom: 2px;
  font-size: 8.5px;
  letter-spacing: 0.18em;
  color: var(--jf-cyan);
}
.jf-msg[data-role="player"] .jf-msg-who { color: var(--jf-purple); }
.jf-msg-text {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.jf-sugs {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.jf-sug {
  padding: 5px 8px;
  background: transparent;
  border: 1px solid var(--jf-line-soft);
  border-radius: 2px;
  color: var(--jf-muted);
  font-family: inherit;
  font-size: 10px;
  cursor: pointer;
}
.jf-sug:hover {
  border-color: var(--jf-cyan);
  color: var(--jf-cyan);
}
.jf-form {
  display: flex;
  gap: 6px;
}
.jf-input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  padding: 0 9px;
  background: rgba(3, 6, 14, 0.85);
  border: 1px solid var(--jf-line-soft);
  border-radius: 2px;
  color: var(--jf-ink);
  font-family: inherit;
  font-size: 11px;
}
.jf-send {
  min-height: 36px;
  padding: 0 12px;
  background: rgba(89, 224, 255, 0.12);
  border: 1px solid var(--jf-cyan);
  border-radius: 2px;
  color: var(--jf-cyan);
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  cursor: pointer;
}
.jf-send:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.jf-meta-foot {
  margin: 0;
  font-size: 9px;
  color: var(--jf-muted);
  letter-spacing: 0.1em;
}

@media (max-width: 720px) {
  .jf-mini-hud {
    left: 12px;
    top: 104px;
    bottom: auto;
    width: 184px;
    padding: 7px 9px;
  }
  .jf-mini-ticker { display: none; }
  .jf-panel {
    top: 64px;
    right: 12px;
    width: calc(100vw - 24px);
    max-height: calc(100vh - 84px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .jf-arc-spin, .jf-panel { animation: none; }
}
`;

export default function FlightDirector({
  open,
  activeTab,
  onTabChange,
  onOpen,
  onClose,
}: FlightDirectorProps) {
  const bounties = useSyncExternalStore(subscribeBounties, bountiesSnapshot, bountiesSnapshot);
  const feedback = useSyncExternalStore(subscribeFeedback, feedbackSnapshot, feedbackSnapshot);
  const lastDebriefAtRef = useRef<string | null>(null);
  const [debrief, setDebrief] = useState<TacticalDebrief | null>(null);
  const [hasUnreadDebrief, setHasUnreadDebrief] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);
  const [ticker, setTicker] = useState("SYSTEMS NOMINAL // READY FOR LAUNCH");
  const [visorAlert, setVisorAlert] = useState<"nominal" | "critical">("nominal");
  const [visorBoost, setVisorBoost] = useState<"normal" | "high">("normal");
  const [bountiesExpanded, setBountiesExpanded] = useState(false);
  const manualToggleRef = useRef(false);
  const lastStateForVisorRef = useRef(mainRunner().state);
  const [decodingMsgId, setDecodingMsgId] = useState<number | null>(null);
  const [decodedChars, setDecodedChars] = useState<number>(0);
  const [messages, setMessages] = useState<DirectorMessage[]>(() => [
    {
      id: 0,
      role: "director",
      text: "Flight Director visor online. Live bounties track automatically on your lower-left HUD. Ask about pickups, combos, ship traits, or galaxies.",
    },
  ]);
  const [input, setInput] = useState("");

  useEffect(() => {
    const syncTelemetry = () => {
      const r = mainRunner();
      if (r.state !== lastStateForVisorRef.current) {
        lastStateForVisorRef.current = r.state;
        if (!manualToggleRef.current) {
          setBountiesExpanded(r.state !== "ready");
        }
      }
      if (r.state === "flying") {
        setVisorAlert(!r.shield && r.hp === 1 ? "critical" : "nominal");
        setVisorBoost(r.speed >= 46 || r.slowmoRemainingS > 0 ? "high" : "normal");
        if (r.comboMultiplier >= 2) {
          setTicker(`COMBO x${r.comboMultiplier} ACTIVE // CHAIN CRYSTALS`);
        } else if (r.slowmoRemainingS > 0) {
          setTicker("TIME DILATION ACTIVE // 0.45X SPEED");
        } else if (!r.shield && r.hp === 1) {
          setTicker("HULL CRITICAL // SEEK GREEN REPAIR CELL");
        } else if (r.nearMissCount > 0) {
          setTicker(`GRAZE TELEMETRY // ${r.nearMissCount} NEAR MISSES`);
        } else {
          setTicker("FLIGHT ACTIVE // TRACKING LIVE BOUNTIES");
        }
      } else if (r.state === "crashed") {
        setVisorAlert("nominal");
        setVisorBoost("normal");
        setTicker("RUN COMPLETE // TACTICAL DEBRIEF READY");
      } else {
        setVisorAlert("nominal");
        setVisorBoost("normal");
        setTicker("SYSTEMS NOMINAL // READY FOR LAUNCH");
      }

      const stats = lastRun();
      if (stats && stats.endedAt !== lastDebriefAtRef.current) {
        lastDebriefAtRef.current = stats.endedAt;
        const nextDebrief = generateTacticalDebrief(stats);
        setDebrief(nextDebrief);
        setHasUnreadDebrief(true);
        setMessages((prev) => [
          ...prev,
          {
            id: prev.length,
            role: "director",
            text: formatDebriefText(nextDebrief),
          },
        ]);
      }
    };
    syncTelemetry();
    const timer = setInterval(syncTelemetry, 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (open && activeTab === "debrief") {
      setHasUnreadDebrief(false);
    }
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const ask = (raw: string) => {
    const question = raw.trim();
    if (!question) return;
    playUiClickSfx();
    const answer = findAnswer(question) ?? FALLBACK_ANSWER;
    const reply = answer.answers.join("\n\n");
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let replyId = 0;
    setMessages((prev) => {
      replyId = prev.length + 1;
      return [
        ...prev,
        { id: prev.length, role: "player", text: question },
        { id: replyId, role: "director", text: reply },
      ];
    });
    if (!reduced) {
      setDecodingMsgId(replyId);
      setDecodedChars(0);
    }
    setInput("");
  };

  useEffect(() => {
    if (decodingMsgId === null) return;
    const target = messages.find((m) => m.id === decodingMsgId);
    if (!target) {
      setDecodingMsgId(null);
      return;
    }
    if (decodedChars >= target.text.length) {
      setDecodingMsgId(null);
      return;
    }
    const step = Math.max(4, Math.ceil(target.text.length / 12));
    const timer = setTimeout(() => {
      setDecodedChars((c) => Math.min(target.text.length, c + step));
    }, 18);
    return () => clearTimeout(timer);
  }, [decodingMsgId, decodedChars, messages]);

  const stats = lastRun();

  const copyReport = async () => {
    if (!stats) return;
    try {
      await navigator.clipboard.writeText(formatRunReport(stats));
      setReportCopied(true);
      setTimeout(() => setReportCopied(false), 1500);
    } catch {
      setReportCopied(false);
    }
  };

  const submitToHub = async () => {
    if (!stats) return;
    const name = loadBoard()[0]?.name ?? "PILOT";
    const score = scoreFor(stats.distance, stats.coins, stats.bonusScore ?? 0);
    try {
      await navigator.clipboard.writeText(`${name} ${score}`);
    } catch {
      // Clipboard optional.
    }
    window.open(DIRECTOR_META.agentUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="jf-root">
      <style>{STYLES}</style>

      {/* Reactive JARVIS Cockpit Corner Reticles */}
      <div
        className="jf-visor-corners"
        data-alert={visorAlert}
        data-boost={visorBoost}
        data-glitch={feedback.glitchPulseId > 0 ? "true" : "false"}
        aria-hidden="true"
      >
        <span className="jf-corner tl" />
        <span className="jf-corner tr" />
        <span className="jf-corner bl" />
        <span className="jf-corner br" />
      </div>

      {/* Compact top-left holographic HUD overlay (auto-compact on title screen) */}
      <aside className="jf-mini-hud" aria-label="Live Bounties HUD">
        <div className={`jf-mini-head${bountiesExpanded ? " is-open" : ""}`}>
          <span className="jf-mini-brand">
            <svg className="jf-arc-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" stroke="#59e0ff" strokeWidth="1.2" strokeDasharray="8 5" />
              <circle cx="12" cy="12" r="5" stroke="#92d1e6" strokeWidth="1.1" strokeDasharray="4 4" />
              <circle cx="12" cy="12" r="1.8" fill="#59e0ff" />
            </svg>
            BOUNTIES
          </span>
          <div className="jf-mini-actions">
            <button
              type="button"
              className={`jf-mini-btn${hasUnreadDebrief ? " has-alert" : ""}`}
              onMouseEnter={() => playUiHoverSfx()}
              onClick={() => {
                playUiToggleSfx(!open);
                onOpen(hasUnreadDebrief ? "debrief" : "comms");
              }}
            >
              {hasUnreadDebrief ? "DEBRIEF" : open ? "OPEN" : "COMMS"}
            </button>
            <button
              type="button"
              className="jf-mini-toggle"
              aria-label={bountiesExpanded ? "Collapse bounties" : "Expand bounties"}
              aria-expanded={bountiesExpanded}
              onMouseEnter={() => playUiHoverSfx()}
              onClick={() => {
                playUiClickSfx();
                manualToggleRef.current = true;
                setBountiesExpanded((prev) => !prev);
              }}
            >
              {bountiesExpanded ? "−" : "+"}
            </button>
          </div>
        </div>

        {bountiesExpanded && (
          <>
            <p className="jf-mini-ticker">{ticker}</p>

            <div className="jf-mini-bounties">
              {bounties.map((b) => {
                const pct = b.target > 0 ? Math.min(100, Math.round((b.current / b.target) * 100)) : 0;
                return (
                  <div key={b.id} className={`jf-mini-b${b.completed ? " is-done" : ""}`}>
                    <div className="jf-mini-b-row">
                      <span className="jf-mini-b-name">{b.completed ? `✓ ${b.title}` : b.title}</span>
                      <span className="jf-mini-b-val">
                        {b.completed ? `+${b.reward}` : `${b.current}/${b.target}`}
                      </span>
                    </div>
                    <div className="jf-mini-bar" aria-hidden="true">
                      <div className="jf-mini-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>

      {/* Top-Right Flight Director Dropdown Panel */}
      {open && (
        <section className="jf-panel" role="dialog" aria-label="Flight Director Overlay">
          <header className="jf-panel-head">
            <h2 className="jf-panel-title">
              <span className="jf-status-led" aria-hidden="true" />
              <span>FLIGHT DIRECTOR</span>
            </h2>
            <button
              type="button"
              className="jf-panel-close"
              aria-label="Close Flight Director"
              onMouseEnter={() => playUiHoverSfx()}
              onClick={() => {
                playUiToggleSfx(false);
                onClose();
              }}
            >
              ×
            </button>
          </header>

          <nav className="jf-tabs" role="tablist" aria-label="Flight Director sections">
            {(
              [
                ["debrief", "Debrief"],
                ["bounties", "Bounties"],
                ["comms", "Comms"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                className="jf-tab"
                onMouseEnter={() => playUiHoverSfx()}
                onClick={() => {
                  playUiClickSfx();
                  onTabChange(id);
                }}
              >
                {label}
              </button>
            ))}
            <span
              className="jf-tab-indicator"
              style={{
                transform: `translateX(${activeTab === "debrief" ? 0 : activeTab === "bounties" ? 100 : 200}%)`,
              }}
              aria-hidden="true"
            />
          </nav>

          <div className="jf-body">
            {activeTab === "debrief" && (
              <>
                {debrief && stats ? (
                  <>
                    <div className="jf-debrief-hero">
                      <div className="jf-grade-ring">
                        <svg
                          viewBox="0 0 54 54"
                          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                          aria-hidden="true"
                        >
                          <circle
                            cx="27"
                            cy="27"
                            r="24"
                            fill="none"
                            stroke="rgba(89, 224, 255, 0.25)"
                            strokeWidth="2"
                          />
                          <circle
                            cx="27"
                            cy="27"
                            r="24"
                            fill="none"
                            stroke={debrief.grade === "S" ? "#ffb43c" : "#59e0ff"}
                            strokeWidth="2"
                            strokeDasharray="110 42"
                          />
                        </svg>
                        <span className="jf-grade-letter" data-grade={debrief.grade}>
                          {debrief.grade}
                        </span>
                      </div>
                      <p className="jf-debrief-headline">{debrief.headline}</p>
                    </div>

                    <div className="jf-spec">
                      <div className="jf-spec-cell">
                        <span className="jf-spec-k">Score</span>
                        <span className="jf-spec-v">
                          {scoreFor(stats.distance, stats.coins, stats.bonusScore ?? 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="jf-spec-cell">
                        <span className="jf-spec-k">Distance</span>
                        <span className="jf-spec-v">{`${Math.floor(stats.distance)} km`}</span>
                      </div>
                      <div className="jf-spec-cell">
                        <span className="jf-spec-k">Crystals / Max Combo</span>
                        <span className="jf-spec-v">{`${stats.coins} / ${stats.maxCombo ?? 0}x`}</span>
                      </div>
                      <div className="jf-spec-cell">
                        <span className="jf-spec-k">Near Misses</span>
                        <span className="jf-spec-v">{stats.nearMisses ?? 0}</span>
                      </div>
                      <div className="jf-spec-cell">
                        <span className="jf-spec-k">Galaxy</span>
                        <span className="jf-spec-v">
                          {STAGE_CATALOG[Math.min(stats.galaxyIndex, STAGE_CATALOG.length - 1)]?.name ?? "Violet Drift"}
                        </span>
                      </div>
                      <div className="jf-spec-cell">
                        <span className="jf-spec-k">Top Speed</span>
                        <span className="jf-spec-v">{`${Math.round(stats.topSpeed)} u/s`}</span>
                      </div>
                    </div>

                    <ul className="jf-insights">
                      {debrief.insights.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>

                    <div className="jf-next-box">{`NEXT // ${debrief.nextAction}`}</div>

                    <div className="jf-actions">
                      <button type="button" className="jf-btn" onClick={copyReport}>
                        {reportCopied ? "Copied" : "Copy Report"}
                      </button>
                      <button type="button" className="jf-btn" onClick={submitToHub}>
                        Submit to Hub
                      </button>
                      <a
                        className="jf-btn"
                        href={DIRECTOR_META.agentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Santai Agent 466
                      </a>
                    </div>
                  </>
                ) : (
                  <p className="jf-msg-text" style={{ color: "#8a94a6" }}>
                    No completed run yet. Launch a flight and finish a run to unlock your graded
                    tactical debrief.
                  </p>
                )}
              </>
            )}

            {activeTab === "bounties" && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="jf-meta-foot">ACTIVE FLIGHT BOUNTIES</span>
                  <button type="button" className="jf-btn" onClick={rotateBounties}>
                    Rotate Bounties
                  </button>
                </div>
                {bounties.map((b) => {
                  const pct = b.target > 0 ? Math.min(100, Math.round((b.current / b.target) * 100)) : 0;
                  return (
                    <div key={b.id} className={`jf-bounty-card${b.completed ? " is-done" : ""}`}>
                      <div className="jf-bounty-top">
                        <span className="jf-bounty-title">
                          {b.completed ? `✓ ${b.title}` : b.title}
                        </span>
                        <span className="jf-bounty-reward">{`+${b.reward} PTS`}</span>
                      </div>
                      <p className="jf-bounty-desc">{b.description}</p>
                      <div className="jf-mini-bar" aria-hidden="true">
                        <div className="jf-mini-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="jf-mini-b-val" style={{ textAlign: "right" }}>
                        {b.completed ? "COMPLETED" : `${b.current} / ${b.target}`}
                      </span>
                    </div>
                  );
                })}
              </>
            )}

            {activeTab === "comms" && (
              <>
                <div
                  className="jf-msgs"
                  role="log"
                  aria-live="polite"
                  ref={(el) => {
                    if (el) el.scrollTop = el.scrollHeight;
                  }}
                >
                  {messages.map((m) => {
                    const isDecoding = m.id === decodingMsgId;
                    const displayText = isDecoding
                      ? `${m.text.slice(0, decodedChars)}▍`
                      : m.text;
                    return (
                      <article key={m.id} className="jf-msg" data-role={m.role}>
                        <span className="jf-msg-who">{m.role === "director" ? "DIRECTOR" : "YOU"}</span>
                        <p className="jf-msg-text">{displayText}</p>
                      </article>
                    );
                  })}
                </div>

                <div className="jf-sugs">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" className="jf-sug" onClick={() => ask(s)}>
                      {s}
                    </button>
                  ))}
                </div>

                <form
                  className="jf-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask(input);
                  }}
                >
                  <input
                    className="jf-input"
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask Flight Director..."
                    aria-label="Ask Flight Director"
                    autoComplete="off"
                  />
                  <button type="submit" className="jf-send" disabled={input.trim().length === 0}>
                    SEND
                  </button>
                </form>

                <p className="jf-meta-foot">
                  {`SANTAI AGENT ${DIRECTOR_META.agentId} / KB ${DIRECTOR_META.kbId} / ${BAKED_ANSWERS.length} FIELD NOTES LOADED`}
                </p>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
