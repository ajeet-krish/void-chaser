"use client";

import { useEffect, useRef, useState } from "react";
import { cursorModeSnapshot, setCursorMode } from "../game/feedback";

const STYLES = `
.vc-cursor-root {
  position: fixed;
  inset: 0;
  z-index: 9999;
  pointer-events: none;
}

.vc-cursor-dot {
  position: fixed;
  top: 0;
  left: 0;
  width: 5px;
  height: 5px;
  margin-left: -2.5px;
  margin-top: -2.5px;
  background: var(--vc-cyan, #59e0ff);
  box-shadow: 0 0 8px rgba(89, 224, 255, 0.9);
  transform-origin: center;
  will-change: transform, opacity;
  transition: opacity 150ms ease;
}

.vc-cursor-reticle {
  position: fixed;
  top: 0;
  left: 0;
  width: 26px;
  height: 26px;
  margin-left: -13px;
  margin-top: -13px;
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform, opacity;
  transition: opacity 150ms ease;
}

.vc-cursor-brackets {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff)),
    linear-gradient(var(--vc-cyan, #59e0ff), var(--vc-cyan, #59e0ff));
  background-position:
    0 0, 0 0,
    100% 0, 100% 0,
    0 100%, 0 100%,
    100% 100%, 100% 100%;
  background-size:
    6px 1.5px, 1.5px 6px,
    6px 1.5px, 1.5px 6px,
    6px 1.5px, 1.5px 6px,
    6px 1.5px, 1.5px 6px;
  background-repeat: no-repeat;
  opacity: 0.72;
  transition:
    transform 150ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 140ms ease,
    filter 140ms ease;
}

.vc-cursor-reticle[data-locked="true"] .vc-cursor-brackets {
  transform: scale(1.32) rotate(45deg);
  opacity: 1;
  filter: drop-shadow(0 0 6px rgba(89, 224, 255, 0.75));
}

.vc-cursor-reticle[data-orbit="true"] .vc-cursor-brackets {
  transform: scale(1.24, 0.88);
  opacity: 0.88;
}

.vc-cursor-orbit-glyph {
  font-family: var(--font-mono, monospace);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.24em;
  color: var(--vc-cyan, #59e0ff);
  opacity: 0;
  transform: scale(0.85);
  transition: opacity 120ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

.vc-cursor-reticle[data-orbit="true"] .vc-cursor-orbit-glyph {
  opacity: 1;
  transform: scale(1);
}

@media (prefers-reduced-motion: reduce), (hover: none), (pointer: coarse) {
  .vc-cursor-root {
    display: none;
  }
}
`;

const INTERACTIVE_SELECTOR =
  'button, a, input, [role="tab"], [data-cursor="interactive"]';

export default function TacticalCursor() {
  const [enabled, setEnabled] = useState(false);
  const dotRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const updateEnabled = () => {
      const active = finePointer.matches && !reducedMotion.matches;
      setEnabled(active);
      document.documentElement.classList.toggle("vc-cursor-enabled", active);
    };

    updateEnabled();
    finePointer.addEventListener("change", updateEnabled);
    reducedMotion.addEventListener("change", updateEnabled);

    return () => {
      finePointer.removeEventListener("change", updateEnabled);
      reducedMotion.removeEventListener("change", updateEnabled);
      document.documentElement.classList.remove("vc-cursor-enabled");
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let targetX = -100;
    let targetY = -100;
    let ringX = -100;
    let ringY = -100;
    let pressed = false;
    let visible = false;
    let isLocked = false;
    let rafId = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;
      if (cursorModeSnapshot() === "flight-hidden") {
        setCursorMode("default");
      }
      const el =
        e.target instanceof HTMLElement
          ? e.target.closest<HTMLElement>(INTERACTIVE_SELECTOR)
          : null;
      isLocked = Boolean(el && !el.hasAttribute("disabled"));
    };

    const onPointerDown = () => {
      pressed = true;
    };

    const onPointerUp = () => {
      pressed = false;
    };

    const onMouseLeave = () => {
      visible = false;
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const dot = dotRef.current;
      const reticle = reticleRef.current;
      if (!dot || !reticle) return;

      const mode = cursorModeSnapshot();
      const hidden = !visible || mode === "flight-hidden";
      dot.style.opacity = hidden ? "0" : "1";
      reticle.style.opacity = hidden ? "0" : "1";

      dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) rotate(45deg) scale(${pressed ? 0.75 : 1})`;

      if (ringX < -50) {
        ringX = targetX;
        ringY = targetY;
      } else {
        ringX += (targetX - ringX) * 0.24;
        ringY += (targetY - ringY) * 0.24;
      }

      const isOrbit = !isLocked && (mode === "orbit" || mode === "orbit-drag");
      reticle.dataset.locked = isLocked ? "true" : "false";
      reticle.dataset.orbit = isOrbit ? "true" : "false";

      const ringScale = pressed ? 0.84 : 1;
      reticle.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) scale(${ringScale})`;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [enabled]);

  if (!enabled) {
    return null;
  }

  return (
    <div className="vc-cursor-root" aria-hidden="true">
      <style>{STYLES}</style>
      <div ref={reticleRef} className="vc-cursor-reticle" data-locked="false" data-orbit="false">
        <span className="vc-cursor-brackets" />
        <span className="vc-cursor-orbit-glyph">&lt;&gt;</span>
      </div>
      <div ref={dotRef} className="vc-cursor-dot" />
    </div>
  );
}
