"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { feedbackSnapshot, subscribeFeedback, type ImpactKind } from "../game/feedback";
import { mainRunner } from "../game/runner";

const STYLES = `
.vc-glitch-layer {
  position: fixed;
  inset: 0;
  z-index: 15;
  pointer-events: none;
  overflow: hidden;
}

.vc-impact-flash {
  position: absolute;
  inset: 0;
  background-color: rgba(255, 255, 255, 0.24);
  background-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4' viewBox='0 0 4 4'%3E%3Crect x='0' y='0' width='2' height='2' fill='rgba(5,8,18,0.65)'/%3E%3Crect x='2' y='2' width='2' height='2' fill='rgba(89,224,255,0.55)'/%3E%3C/svg%3E");
  mix-blend-mode: screen;
  animation: vc-impact-frame 60ms steps(2, end) forwards;
}

.vc-impact-flash[data-kind="hull"],
.vc-impact-flash[data-kind="crash"] {
  background-color: rgba(255, 59, 92, 0.34);
}

@keyframes vc-impact-frame {
  0% { opacity: 1; }
  75% { opacity: 0.9; }
  100% { opacity: 0; }
}

.vc-rgb-tear {
  position: absolute;
  inset: 0;
  animation: vc-tear-anim 280ms steps(4, end) forwards;
}

.vc-rgb-tear[data-kind="shield"] {
  box-shadow:
    inset 6px 0 0 rgba(89, 224, 255, 0.45),
    inset -6px 0 0 rgba(176, 106, 255, 0.45);
}

.vc-rgb-tear[data-kind="hull"],
.vc-rgb-tear[data-kind="crash"] {
  box-shadow:
    inset 8px 0 0 rgba(255, 59, 92, 0.55),
    inset -8px 0 0 rgba(89, 224, 255, 0.5);
}

.vc-rgb-tear[data-kind="warp"] {
  box-shadow:
    inset 0 0 60px rgba(89, 224, 255, 0.28),
    inset 5px 0 0 rgba(176, 106, 255, 0.35),
    inset -5px 0 0 rgba(89, 224, 255, 0.35);
  animation-duration: 320ms;
}

.vc-rgb-tear[data-kind="nearmiss"] {
  box-shadow: inset 0 0 42px rgba(255, 180, 60, 0.26);
  animation-duration: 180ms;
}

@keyframes vc-tear-anim {
  0% { opacity: 1; transform: translateX(0); }
  25% { opacity: 0.95; transform: translateX(-4px); }
  50% { opacity: 0.7; transform: translateX(5px); }
  75% { opacity: 0.4; transform: translateX(-2px); }
  100% { opacity: 0; transform: translateX(0); }
}

.vc-tear-bars {
  position: absolute;
  inset: 0;
  animation: vc-bars-fade 280ms steps(3, end) forwards;
}

.vc-tear-bar {
  position: absolute;
  left: 0;
  right: 0;
  background: linear-gradient(90deg, rgba(255, 59, 92, 0.35), rgba(89, 224, 255, 0.4), transparent);
}

.vc-tear-bar.b1 { top: 18%; height: 3px; transform: translateX(-14px); }
.vc-tear-bar.b2 { top: 47%; height: 5px; transform: translateX(18px); }
.vc-tear-bar.b3 { top: 76%; height: 2px; transform: translateX(-10px); }

@keyframes vc-bars-fade {
  0% { opacity: 0.95; }
  100% { opacity: 0; }
}

.vc-signal-tag {
  position: absolute;
  top: 74px;
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 10px;
  background: rgba(5, 8, 18, 0.88);
  border: 1px solid var(--vc-crimson);
  color: var(--vc-crimson);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  clip-path: var(--vc-chamfer-sm);
  animation: vc-bars-fade 300ms ease-out forwards;
}

.vc-critical-vignette {
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 90px rgba(255, 59, 92, 0.34);
  border: 1px solid rgba(255, 59, 92, 0.35);
  background-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4' viewBox='0 0 4 4'%3E%3Crect x='0' y='0' width='1' height='1' fill='rgba(255,59,92,0.08)'/%3E%3Crect x='2' y='2' width='1' height='1' fill='rgba(255,59,92,0.08)'/%3E%3C/svg%3E");
  animation: vc-critical-pulse 1.1s ease-in-out infinite;
}

@keyframes vc-critical-pulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 0.9; }
}

@media (prefers-reduced-motion: reduce) {
  .vc-impact-flash,
  .vc-tear-bars,
  .vc-signal-tag {
    display: none;
  }
  .vc-rgb-tear {
    animation: none;
    opacity: 0.4;
  }
  .vc-critical-vignette {
    animation: none;
    opacity: 0.55;
  }
}
`;

export default function GlitchOverlay() {
  const feedback = useSyncExternalStore(subscribeFeedback, feedbackSnapshot, feedbackSnapshot);
  const [activePulse, setActivePulse] = useState<{ id: number; kind: ImpactKind } | null>(null);
  const [criticalHull, setCriticalHull] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPulseIdRef = useRef(0);

  useEffect(() => {
    if (feedback.glitchPulseId <= lastPulseIdRef.current || feedback.impactKind === "none") {
      return;
    }
    lastPulseIdRef.current = feedback.glitchPulseId;
    const kind = feedback.impactKind;
    setActivePulse({ id: feedback.glitchPulseId, kind });

    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    const duration = kind === "nearmiss" ? 190 : 320;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setActivePulse(null);
    }, duration);
  }, [feedback.glitchPulseId, feedback.impactKind]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const checkCritical = () => {
      const r = mainRunner();
      setCriticalHull(r.state === "flying" && !r.shield && r.hp === 1);
    };
    checkCritical();
    const interval = setInterval(checkCritical, 200);
    return () => clearInterval(interval);
  }, []);

  if (!activePulse && !criticalHull) {
    return null;
  }

  const isHeavyHit =
    activePulse?.kind === "hull" ||
    activePulse?.kind === "shield" ||
    activePulse?.kind === "crash";

  return (
    <div className="vc-glitch-layer" aria-hidden="true">
      <style>{STYLES}</style>
      {criticalHull && <div className="vc-critical-vignette" />}
      {activePulse && (
        <div key={activePulse.id}>
          {isHeavyHit && <div className="vc-impact-flash" data-kind={activePulse.kind} />}
          <div className="vc-rgb-tear" data-kind={activePulse.kind} />
          {(activePulse.kind === "hull" || activePulse.kind === "crash") && (
            <>
              <div className="vc-tear-bars">
                <div className="vc-tear-bar b1" />
                <div className="vc-tear-bar b2" />
                <div className="vc-tear-bar b3" />
              </div>
              <div className="vc-signal-tag">
                {activePulse.kind === "crash" ? "SIGNAL LOST" : "SIGNAL INTERFERENCE"}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
