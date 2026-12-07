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
  width: 6px;
  height: 6px;
  margin-left: -3px;
  margin-top: -3px;
  background: var(--vc-cyan, #59e0ff);
  box-shadow: 0 0 8px rgba(89, 224, 255, 0.85);
  clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
  will-change: transform, opacity;
  transition: opacity 160ms ease;
}

.vc-cursor-ring {
  position: fixed;
  top: 0;
  left: 0;
  width: 28px;
  height: 28px;
  margin-left: -14px;
  margin-top: -14px;
  border: 1px solid rgba(89, 224, 255, 0.55);
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px);
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform, width, height, opacity;
  transition:
    border-color 140ms ease,
    background 140ms ease,
    opacity 160ms ease;
}

.vc-cursor-ring[data-locked="true"] {
  border-color: var(--vc-cyan, #59e0ff);
  background: rgba(89, 224, 255, 0.08);
  box-shadow: 0 0 14px rgba(89, 224, 255, 0.25);
}

.vc-cursor-ring[data-orbit="true"] {
  width: 38px;
  height: 24px;
  margin-left: -19px;
  margin-top: -12px;
  border-color: rgba(146, 209, 230, 0.78);
}

.vc-cursor-orbit-glyph {
  font-family: var(--font-mono, monospace);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--vc-cyan, #59e0ff);
  opacity: 0;
  transition: opacity 120ms ease;
}

.vc-cursor-ring[data-orbit="true"] .vc-cursor-orbit-glyph {
  opacity: 1;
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
  const ringRef = useRef<HTMLDivElement>(null);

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
    let lockedEl: HTMLElement | null = null;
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
      lockedEl = el && !el.hasAttribute("disabled") ? el : null;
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
      const ring = ringRef.current;
      if (!dot || !ring) return;

      const mode = cursorModeSnapshot();
      const hidden = !visible || mode === "flight-hidden";
      dot.style.opacity = hidden ? "0" : "1";
      ring.style.opacity = hidden ? "0" : "1";

      dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) scale(${pressed ? 0.75 : 1})`;

      if (lockedEl && document.contains(lockedEl)) {
        const rect = lockedEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        ringX += (cx - ringX) * 0.28;
        ringY += (cy - ringY) * 0.28;
        const w = Math.min(rect.width + 10, 220);
        const h = Math.min(rect.height + 8, 72);
        ring.style.width = `${w}px`;
        ring.style.height = `${h}px`;
        ring.style.marginLeft = `${-w / 2}px`;
        ring.style.marginTop = `${-h / 2}px`;
        ring.dataset.locked = "true";
        ring.dataset.orbit = "false";
      } else {
        ringX += (targetX - ringX) * 0.22;
        ringY += (targetY - ringY) * 0.22;
        const isOrbit = mode === "orbit" || mode === "orbit-drag";
        ring.style.width = "";
        ring.style.height = "";
        ring.style.marginLeft = "";
        ring.style.marginTop = "";
        ring.dataset.locked = "false";
        ring.dataset.orbit = isOrbit ? "true" : "false";
      }

      const ringScale = pressed ? 0.84 : 1;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) scale(${ringScale})`;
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
      <div ref={ringRef} className="vc-cursor-ring" data-locked="false" data-orbit="false">
        <span className="vc-cursor-orbit-glyph">&lt;&gt;</span>
      </div>
      <div ref={dotRef} className="vc-cursor-dot" />
    </div>
  );
}
