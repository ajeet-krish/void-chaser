"use client";

interface LeftRailProps {
  dest: number;
  power: number;
  fuel: number;
  angle: number;
  setDest: (d: number) => void;
  setPower: (v: number) => void;
  setFuel: (v: number) => void;
  setAngle: (v: number) => void;
  launch: () => void;
  verify: () => void;
  preset: string;
  applyPreset: (key: string) => void;
  kernel: string;
}

const DESTS = [
  { icon: "🛰️", label: "Reach orbit" },
  { icon: "🌙", label: "To the Moon" },
  { icon: "🚀", label: "Escape Earth" },
  { icon: "🌌", label: "Deep space" },
];

const PRESETS = [
  { key: "orbit", label: "Reach orbit", note: "Park in low Earth orbit." },
  { key: "moon", label: "To the Moon", note: "A longer climb across the gap." },
  { key: "mars", label: "Escape to Mars", note: "Break free and head outward." },
  { key: "deep", label: "Deep space", note: "Leave Earth behind for good." },
  { key: "fallback", label: "Falls back", note: "Not enough thrust to make it." },
];

const PROBLEM =
  "Orbital mechanics is hard to feel from equations. Turn the tradeoffs into three dials and watch the arc respond.";
const CONTRIBUTIONS =
  "Built fresh during Sant.ai Hack Week with a Rust physics core, a Three.js space view, and a canvas telemetry strip.";
const CREDITS =
  "$100 budget. Agent chats and workflow runs bill credits. The simulation runs on your device and costs no credits.";
const LIMITS =
  "A 2D model shown in 3D. Point-mass Earth and a prescribed circular Moon. Simple atmosphere and textbook engines. The orbit after launch is highly elliptical. Not for mission planning. Moon is a prescribed circle, not a full n-body orbit. Mars is a direction marker, not a modeled destination. Distances beyond Earth are log-compressed and body sizes are exaggerated.";

export default function LeftRail({
  dest,
  power,
  fuel,
  angle,
  setDest,
  setPower,
  setFuel,
  setAngle,
  launch,
  verify,
  preset,
  applyPreset,
  kernel,
}: LeftRailProps) {
  const thrust = Math.round(1500 + (power / 100) * 4500);
  const propellant = Math.round((20000 + (fuel / 100) * 180000) / 1000);
  const degrees = Math.round(angle);

  return (
    <aside className="rail-left" aria-label="Mission control" data-kernel={kernel}>
      <h2>Mission control</h2>

      <section className="rail-section">
        <h3>Destination</h3>
        {DESTS.map((d, i) => (
          <button
            key={d.label}
            type="button"
            className={`dest${dest === i ? " is-selected" : ""}`}
            data-dest={i}
            aria-pressed={dest === i}
            onClick={() => setDest(i)}
          >
            <span className="dest-icon" aria-hidden="true">
              {d.icon}
            </span>
            <span className="dest-label">{d.label}</span>
          </button>
        ))}
      </section>

      <section className="rail-section">
        <h3>Rocket</h3>
        <div className="knob">
          <div className="knob-head">
            <span className="label">Rocket power</span>
            <span className="value">{thrust} kN</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step="any"
            value={power}
            onChange={(e) => setPower(Number(e.target.value))}
            aria-label="Rocket power"
          />
        </div>

        <div className="knob">
          <div className="knob-head">
            <span className="label">Fuel</span>
            <span className="value">{propellant} t</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step="any"
            value={fuel}
            onChange={(e) => setFuel(Number(e.target.value))}
            aria-label="Fuel"
          />
        </div>

        <div className="knob">
          <div className="knob-head">
            <span className="label">Launch angle</span>
            <span className="value">{degrees}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            step="any"
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            aria-label="Launch angle"
          />
        </div>
      </section>

      <section className="rail-section">
        <button type="button" id="launch" className="launch" onClick={launch}>
          Launch
        </button>
        <button type="button" id="verify-btn" className="verify-btn" onClick={verify}>
          Check the physics
        </button>
      </section>

      <section className="rail-section">
        <h3>Try a preset</h3>
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            className="mission"
            data-preset={p.key}
            aria-pressed={preset === p.key}
            onClick={() => applyPreset(p.key)}
          >
            {p.label}
            <span className="mission-note">{p.note}</span>
          </button>
        ))}
        <p className="rail-foot">Presets set the destination and all three dials.</p>
      </section>

      <details className="about-details">
        <summary>About and limits</summary>
        <section className="transparency-grid">
          <article id="t-problem">
            <h3>The problem</h3>
            <p>{PROBLEM}</p>
          </article>
          <article id="t-contrib">
            <h3>Event contributions</h3>
            <p>{CONTRIBUTIONS}</p>
          </article>
          <article id="t-credits">
            <h3>Credits</h3>
            <p>{CREDITS}</p>
          </article>
          <article id="t-limits">
            <h3>Limitations</h3>
            <p>{LIMITS}</p>
          </article>
        </section>
      </details>
    </aside>
  );
}
