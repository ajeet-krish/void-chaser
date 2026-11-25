"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useMission } from "../hooks/useMission";
import { DEST_NAMES } from "../lib/presets";
import LeftRail from "./LeftRail";
import StatusChip from "./StatusChip";
import Telemetry from "./Telemetry";
import Scrubber from "./Scrubber";
import VerdictPanel from "./VerdictPanel";
import ShareBar from "./ShareBar";

const SceneCanvas = dynamic(() => import("../scene/SceneCanvas"), { ssr: false });

export default function MissionApp() {
  const m = useMission();
  const [overlayOpen, setOverlayOpen] = useState(false);
  useEffect(() => { if (m.phase === "verdict") setOverlayOpen(true); }, [m.phase]);
  const row = m.result ? m.result.rows[Math.min(m.result.rows.length - 1, Math.round(m.progress * (m.result.rows.length - 1)))] : null;
  const alt = row ? Math.round(Math.hypot(row.x, row.y) - 6371) + " km" : "0 km";
  const speed = row ? Math.hypot(row.vx, row.vy).toFixed(1) + " km/s" : "0.0 km/s";
  const fuel = row ? Math.round(row.m / 1000) + " t" : "88 t";

  return (
    <div className="app">
      <header className="topbar">
        <div className="wordmark">LAUNCH LAB 3D</div>
        <div className="tagline">Build a mission. Watch it fly in true 3D.</div>
        <StatusChip label="Kernel" value={m.kernel} />
        <StatusChip label="Destination" value={DEST_NAMES[m.cfg[0]] || "Mission"} />
      </header>
      <div id="shell" className="shell">
        <LeftRail
          dest={m.cfg[0]}
          power={(m.cfg[1] - 1500) / 45}
          fuel={(m.cfg[2] - 20000) / 1800}
          angle={m.cfg[3]}
          setDest={m.setDest}
          setPower={m.setPower}
          setFuel={m.setFuel}
          setAngle={m.setAngle}
          launch={m.launch}
          verify={m.verifyNow}
          preset=""
          applyPreset={m.applyPreset}
          kernel={m.kernel}
        />
        <div className="resize-handle" data-handle="left" role="separator" aria-orientation="vertical" aria-label="Resize mission rail" />
        <main id="center" className="center">
          <div className="scene-wrap"><SceneCanvas playing={m.playing} dest={m.cfg[0]} /></div>
          <Telemetry alt={alt} speed={speed} fuel={fuel} />
          <Scrubber playing={m.playing} progress={m.progress} toggle={m.togglePlay} seek={m.seek} />
          <div className="status-line">
            <div className="track"><div className="fill" style={{ width: Math.round(m.progress * 100) + "%" }} /></div>
            <div id="status-line" className="msg" role="status">{m.status}</div>
          </div>
          <VerdictPanel open={overlayOpen && m.phase === "verdict"} verdict={m.verdict} debrief={m.debrief} onClose={() => setOverlayOpen(false)} />
          {overlayOpen && m.phase === "verdict" && <ShareBar config={m.cfg as number[]} headline={m.verdict ? m.verdict.head : "Flight complete"} />}
        </main>
      </div>
    </div>
  );
}
