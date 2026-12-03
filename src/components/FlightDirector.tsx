"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useGame, gameEvents, logEvent } from "../game/store";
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
import { lastRun } from "../game/run-stats";
import { formatDebriefText, generateTacticalDebrief } from "../game/debrief";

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
.sf-director {
  --sf-bg: rgba(7, 11, 20, 0.84);
  --sf-panel: rgba(12, 18, 32, 0.72);
  --sf-sunken: rgba(4, 7, 14, 0.88);
  --sf-line: rgba(139, 233, 253, 0.2);
  --sf-ink: #f2f6ff;
  --sf-muted: #8a94a6;
  --sf-cyan: #59e0ff;
  --sf-green: #50fa7b;
  --sf-purple: #b06aff;
  --sf-orange: #ffb43c;
  --sf-pink: #ff79c6;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  width: 100%;
  min-width: 0;
  max-height: 100%;
  padding: 0.85rem;
  background: var(--sf-bg);
  backdrop-filter: blur(14px);
  border: 1px solid var(--sf-line);
  border-radius: 5px;
  color: var(--sf-ink);
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}
.sf-director *,
.sf-director *::before,
.sf-director *::after {
  box-sizing: border-box;
}
.sf-director :focus-visible {
  outline: 2px solid var(--sf-cyan);
  outline-offset: 2px;
}
.sf-dir-head {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.sf-dir-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.sf-dir-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: var(--sf-ink);
}
.sf-dir-status {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 9px;
  letter-spacing: 0.18em;
  color: var(--sf-green);
}
.sf-dir-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--sf-green);
  box-shadow: 0 0 6px rgba(80, 250, 123, 0.8);
  animation: sf-dir-blink 2.4s ease-in-out infinite;
}
@keyframes sf-dir-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
.sf-dir-provenance {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.45rem 0.55rem;
  background: rgba(139, 233, 253, 0.05);
  border: 1px solid rgba(139, 233, 253, 0.25);
  border-left: 3px solid var(--sf-cyan);
}
.sf-dir-prov-text {
  font-size: 9.5px;
  letter-spacing: 0.16em;
  color: var(--sf-cyan);
}
.sf-dir-live {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 0.8rem;
  border: 1px solid var(--sf-orange);
  border-radius: 2px;
  color: var(--sf-orange);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-decoration: none;
  transition: background 0.15s ease, color 0.15s ease;
}
.sf-dir-live:hover {
  background: rgba(255, 184, 108, 0.12);
}
.sf-dir-msgs {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1 1 auto;
  min-height: 140px;
  max-height: min(340px, 42vh);
  overflow-y: auto;
  padding: 0.55rem;
  background: var(--sf-sunken);
  border: 1px solid var(--sf-line);
  scrollbar-width: thin;
  scrollbar-color: #44475a transparent;
}
.sf-dir-msgs::-webkit-scrollbar {
  width: 6px;
}
.sf-dir-msgs::-webkit-scrollbar-thumb {
  background: #44475a;
}
.sf-dir-msgs::-webkit-scrollbar-track {
  background: transparent;
}
.sf-dir-msg {
  padding: 0.45rem 0.55rem;
  border-left: 2px solid var(--sf-cyan);
  background: rgba(139, 233, 253, 0.05);
}
.sf-dir-msg[data-role="player"] {
  border-left-color: var(--sf-purple);
  background: rgba(189, 147, 249, 0.07);
}
.sf-dir-msg-who {
  display: block;
  margin-bottom: 0.2rem;
  font-size: 8.5px;
  letter-spacing: 0.2em;
  color: var(--sf-cyan);
}
.sf-dir-msg[data-role="player"] .sf-dir-msg-who {
  color: var(--sf-purple);
}
.sf-dir-msg-text {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--sf-ink);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.sf-dir-block-h {
  margin: 0 0 0.4rem;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.2em;
  color: var(--sf-purple);
}
.sf-dir-mission,
.sf-dir-events {
  padding: 0.55rem 0.6rem;
  background: var(--sf-panel);
  border: 1px solid var(--sf-line);
  border-radius: 4px;
}
.sf-dir-bounty-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.45rem;
}
.sf-dir-bounty-rotate {
  padding: 0.2rem 0.5rem;
  background: transparent;
  border: 1px solid var(--sf-line);
  border-radius: 2px;
  color: var(--sf-muted);
  font-family: inherit;
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
}
.sf-dir-bounty-rotate:hover {
  border-color: var(--sf-cyan);
  color: var(--sf-cyan);
}
.sf-dir-bounties {
  display: grid;
  gap: 0.55rem;
}
.sf-dir-bounty {
  display: grid;
  gap: 0.25rem;
  padding: 0.45rem 0.5rem;
  background: rgba(7, 11, 20, 0.55);
  border: 1px solid rgba(138, 148, 166, 0.18);
  border-radius: 3px;
}
.sf-dir-bounty.is-done {
  border-color: rgba(80, 250, 123, 0.45);
}
.sf-dir-bounty-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}
.sf-dir-bounty-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--sf-ink);
}
.sf-dir-bounty.is-done .sf-dir-bounty-title {
  color: var(--sf-green);
}
.sf-dir-bounty-reward {
  font-size: 9.5px;
  font-weight: 700;
  color: var(--sf-orange);
  font-variant-numeric: tabular-nums;
}
.sf-dir-bounty-desc {
  margin: 0;
  font-size: 10px;
  color: var(--sf-muted);
}
.sf-dir-bounty-bar {
  height: 3px;
  background: rgba(138, 148, 166, 0.2);
  border-radius: 2px;
  overflow: hidden;
}
.sf-dir-bounty-fill {
  height: 100%;
  background: var(--sf-cyan);
  transition: width 160ms ease;
}
.sf-dir-bounty.is-done .sf-dir-bounty-fill {
  background: var(--sf-green);
}
.sf-dir-bounty-count {
  font-size: 9px;
  color: var(--sf-muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.sf-dir-ev-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.45rem;
}
.sf-dir-ev {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0.5rem;
  align-items: baseline;
}
.sf-dir-ev-kind {
  font-size: 8px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  padding: 0.15rem 0.35rem;
  border: 1px solid currentColor;
  color: var(--sf-cyan);
}
.sf-dir-ev[data-kind="discovery"] .sf-dir-ev-kind {
  color: var(--sf-green);
}
.sf-dir-ev[data-kind="warp"] .sf-dir-ev-kind {
  color: var(--sf-purple);
}
.sf-dir-ev[data-kind="scan"] .sf-dir-ev-kind {
  color: var(--sf-cyan);
}
.sf-dir-ev[data-kind="mission"] .sf-dir-ev-kind {
  color: var(--sf-orange);
}
.sf-dir-ev[data-kind="director"] .sf-dir-ev-kind {
  color: var(--sf-pink);
}
.sf-dir-ev-body {
  display: grid;
  gap: 0.1rem;
  min-width: 0;
}
.sf-dir-ev-label {
  font-size: 11px;
  color: var(--sf-ink);
  overflow-wrap: anywhere;
}
.sf-dir-ev-detail {
  font-size: 9.5px;
  color: var(--sf-muted);
  overflow-wrap: anywhere;
}
.sf-dir-empty {
  margin: 0;
  font-size: 10px;
  line-height: 1.5;
  color: var(--sf-muted);
}
.sf-dir-sugs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.sf-dir-sug {
  flex: 1 1 auto;
  min-width: 130px;
  min-height: 44px;
  padding: 0.35rem 0.6rem;
  background: transparent;
  border: 1px solid var(--sf-line);
  border-radius: 2px;
  color: var(--sf-muted);
  font-family: inherit;
  font-size: 10.5px;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease;
}
.sf-dir-sug:hover {
  border-color: var(--sf-cyan);
  color: var(--sf-cyan);
}
.sf-dir-form {
  display: grid;
  gap: 0.35rem;
}
.sf-dir-form-label {
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--sf-muted);
}
.sf-dir-form-row {
  display: flex;
  gap: 0.4rem;
}
.sf-dir-input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 44px;
  padding: 0 0.7rem;
  background: var(--sf-sunken);
  border: 1px solid var(--sf-line);
  border-radius: 2px;
  color: var(--sf-ink);
  font-family: inherit;
  font-size: 12px;
}
.sf-dir-input::placeholder {
  color: #8a93b8;
}
.sf-dir-send {
  min-height: 44px;
  padding: 0 1.1rem;
  background: transparent;
  border: 1px solid var(--sf-purple);
  border-radius: 2px;
  color: var(--sf-purple);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  cursor: pointer;
  transition: background 0.15s ease;
}
.sf-dir-send:hover:not(:disabled) {
  background: rgba(189, 147, 249, 0.14);
}
.sf-dir-send:disabled {
  border-color: var(--sf-line);
  color: #6272a4;
  cursor: not-allowed;
}
.sf-dir-foot {
  display: grid;
  gap: 0.25rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--sf-line);
}
.sf-dir-count {
  margin: 0;
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--sf-muted);
}
.sf-dir-note {
  margin: 0;
  font-size: 9.5px;
  line-height: 1.5;
  color: var(--sf-muted);
}
@media (max-width: 560px) {
  .sf-dir-provenance {
    flex-direction: column;
    align-items: stretch;
  }
  .sf-dir-live {
    width: 100%;
  }
  .sf-dir-title-row {
    flex-wrap: wrap;
  }
  .sf-dir-form-row {
    flex-direction: column;
  }
  .sf-dir-send {
    width: 100%;
  }
  .sf-dir-ev {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sf-dir-dot {
    animation: none;
  }
}
`;

export default function FlightDirector() {
  const snapshot = useGame();
  const bounties = useSyncExternalStore(subscribeBounties, bountiesSnapshot, bountiesSnapshot);
  const lastDebriefAtRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<DirectorMessage[]>(() => [
    {
      id: 0,
      role: "director",
      text: "Flight Director online. I track live bounties during flight and deliver a tactical debrief after every run. Ask about controls, combos, ship traits, or galaxies.",
    },
  ]);
  const [input, setInput] = useState("");

  useEffect(() => {
    const checkDebrief = () => {
      const stats = lastRun();
      if (!stats || stats.endedAt === lastDebriefAtRef.current) {
        return;
      }
      lastDebriefAtRef.current = stats.endedAt;
      const debrief = generateTacticalDebrief(stats);
      setMessages((prev) => [
        ...prev,
        {
          id: prev.length,
          role: "director",
          text: formatDebriefText(debrief),
        },
      ]);
    };
    checkDebrief();
    const timer = setInterval(checkDebrief, 300);
    return () => clearInterval(timer);
  }, []);

  const triggerManualDebrief = () => {
    const stats = lastRun();
    if (!stats) {
      setMessages((prev) => [
        ...prev,
        {
          id: prev.length,
          role: "director",
          text: "No completed run recorded yet. Launch a flight and crash or finish to generate a tactical debrief.",
        },
      ]);
      return;
    }
    const debrief = generateTacticalDebrief(stats);
    setMessages((prev) => [
      ...prev,
      { id: prev.length, role: "player", text: "Debrief my last run" },
      { id: prev.length + 1, role: "director", text: formatDebriefText(debrief) },
    ]);
  };

  const ask = (raw: string) => {
    const question = raw.trim();
    if (!question) return;
    const answer =
      findAnswer(question, snapshot.targetId ?? undefined, snapshot.hoverId ?? undefined) ??
      FALLBACK_ANSWER;
    const reply = answer.answers.join("\n\n");
    setMessages((prev) => [
      ...prev,
      { id: prev.length, role: "player", text: question },
      { id: prev.length + 1, role: "director", text: reply },
    ]);
    logEvent("director", question, answer.id);
    setInput("");
  };

  const recent = [...gameEvents].slice(-6).reverse();

  return (
    <section className="sf-director" aria-labelledby="sf-dir-title">
      <style>{STYLES}</style>

      <header className="sf-dir-head">
        <div className="sf-dir-title-row">
          <h2 className="sf-dir-title" id="sf-dir-title">
            FLIGHT DIRECTOR
          </h2>
          <span className="sf-dir-status">
            <span className="sf-dir-dot" aria-hidden="true" />
            LIVE TELEMETRY
          </span>
        </div>
        <div className="sf-dir-provenance">
          <span className="sf-dir-prov-text">
            {`SANTAI AGENT ${DIRECTOR_META.agentId} / KB ${DIRECTOR_META.kbId}`}
          </span>
          <a
            className="sf-dir-live"
            href={DIRECTOR_META.agentUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            ASK LIVE ON SANTAI
          </a>
        </div>
      </header>

      <div
        className="sf-dir-msgs"
        role="log"
        aria-live="polite"
        aria-label="Flight Director transcript"
        ref={(el) => {
          if (el) el.scrollTop = el.scrollHeight;
        }}
      >
        {messages.map((m) => (
          <article key={m.id} className="sf-dir-msg" data-role={m.role}>
            <span className="sf-dir-msg-who">{m.role === "director" ? "DIRECTOR" : "YOU"}</span>
            <p className="sf-dir-msg-text">{m.text}</p>
          </article>
        ))}
      </div>

      <section className="sf-dir-mission" aria-labelledby="sf-dir-mission-h">
        <div className="sf-dir-bounty-head">
          <h3 className="sf-dir-block-h" id="sf-dir-mission-h" style={{ margin: 0 }}>
            LIVE BOUNTIES
          </h3>
          <div style={{ display: "flex", gap: "0.35rem" }}>
            <button type="button" className="sf-dir-bounty-rotate" onClick={triggerManualDebrief}>
              Debrief
            </button>
            <button type="button" className="sf-dir-bounty-rotate" onClick={rotateBounties}>
              Rotate
            </button>
          </div>
        </div>
        <div className="sf-dir-bounties">
          {bounties.map((b) => {
            const pct = b.target > 0 ? Math.min(100, Math.round((b.current / b.target) * 100)) : 0;
            return (
              <div key={b.id} className={`sf-dir-bounty${b.completed ? " is-done" : ""}`}>
                <div className="sf-dir-bounty-row">
                  <span className="sf-dir-bounty-title">
                    {b.completed ? `✓ ${b.title}` : b.title}
                  </span>
                  <span className="sf-dir-bounty-reward">{`+${b.reward}`}</span>
                </div>
                <p className="sf-dir-bounty-desc">{b.description}</p>
                <div className="sf-dir-bounty-bar" aria-hidden="true">
                  <div className="sf-dir-bounty-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="sf-dir-bounty-count">
                  {b.completed ? "COMPLETED" : `${b.current} / ${b.target}`}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="sf-dir-events" aria-labelledby="sf-dir-events-h">
        <h3 className="sf-dir-block-h" id="sf-dir-events-h">
          DISCOVERY LOG
        </h3>
        {recent.length === 0 ? (
          <p className="sf-dir-empty">
            No entries yet. Ask about the run, the pickups, or the physics to fill this log.
          </p>
        ) : (
          <ul className="sf-dir-ev-list">
            {recent.map((ev) => (
              <li key={ev.id} className="sf-dir-ev" data-kind={ev.kind}>
                <span className="sf-dir-ev-kind">{ev.kind}</span>
                <span className="sf-dir-ev-body">
                  <span className="sf-dir-ev-label">{ev.label}</span>
                  <span className="sf-dir-ev-detail">{ev.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="sf-dir-sugs" role="group" aria-label="Suggested questions">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="sf-dir-sug" onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>

      <form
        className="sf-dir-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <label className="sf-dir-form-label" htmlFor="sf-dir-input">
          Your question
        </label>
        <div className="sf-dir-form-row">
          <input
            id="sf-dir-input"
            className="sf-dir-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask the Flight Director"
            autoComplete="off"
          />
          <button
            className="sf-dir-send"
            type="submit"
            disabled={input.trim().length === 0}
          >
            SEND
          </button>
        </div>
      </form>

      <footer className="sf-dir-foot">
        <p className="sf-dir-count">{BAKED_ANSWERS.length} answers loaded for this console.</p>
        <p className="sf-dir-note">
          Answers pre generated from the live Santai agent and grounded in knowledge base 835.
          No runtime token is required.
        </p>
      </footer>
    </section>
  );
}
