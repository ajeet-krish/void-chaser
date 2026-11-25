"use client";

interface TelemetryProps {
  alt: string;
  speed: string;
  fuel: string;
}

export default function Telemetry({ alt, speed, fuel }: TelemetryProps) {
  return (
    <div className="hud">
      <div className="readout">
        <span className="k">Altitude</span>
        <span className="v">{alt}</span>
      </div>
      <div className="readout">
        <span className="k">Speed</span>
        <span className="v">{speed}</span>
      </div>
      <div className="readout">
        <span className="k">Fuel</span>
        <span className="v">{fuel}</span>
      </div>
      <div className="telemetry-strip">
        <span className="chart-label">ALTITUDE</span>
        <canvas
          id="chart-alt"
          width={360}
          height={80}
          role="img"
          aria-label="Altitude trace over mission time"
        />
        <span className="chart-label">SPEED</span>
        <canvas
          id="chart-spd"
          width={360}
          height={80}
          role="img"
          aria-label="Speed trace over mission time"
        />
      </div>
    </div>
  );
}
