"use client";

import { DEST_NAMES } from "../lib/presets";

interface ShareBarProps {
  config: number[];
  headline: string;
}

export default function ShareBar({ config, headline }: ShareBarProps) {
  const dest = DEST_NAMES[config[0] ?? 0] ?? "Mission target";
  const power = config[1] ?? 0;
  const fuel = config[2] ?? 0;
  const angle = config[3] ?? 0;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      return;
    }
  };

  const savePoster = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0B1024";
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = "#F2F5FF";
    ctx.font = "bold 64px sans-serif";
    ctx.fillText(headline, 60, 120);

    ctx.font = "28px monospace";
    ctx.fillStyle = "#57C7FF";
    const details = [
      `POWER   ${power} kN`,
      `FUEL    ${fuel} kg`,
      `ANGLE   ${angle}°`,
      headline,
    ];
    details.forEach((line, i) => ctx.fillText(line, 60, 220 + i * 50));

    ctx.textAlign = "right";
    ctx.font = "20px sans-serif";
    ctx.fillStyle = "#8A93B8";
    ctx.fillText("MADE WITH SANTAI", 1140, 570);
    ctx.textAlign = "left";

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "launch-lab-flight-poster.png";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div id="share" className="share">
      <div id="share-card" className="share-card">
        <p>DESTINATION  {dest}</p>
        <p>POWER        {power} kN</p>
        <p>FUEL         {fuel} kg</p>
        <p>ANGLE        {angle}°</p>
        <p>{headline}</p>
      </div>
      <div className="share-actions">
        <button id="copy-link" className="copy-link" type="button" onClick={copyLink}>
          Copy link
        </button>
        <button id="save-poster" className="save-poster" type="button" onClick={savePoster}>
          Save poster
        </button>
      </div>
    </div>
  );
}
