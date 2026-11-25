"use client";

interface ScrubberProps {
  playing: boolean;
  progress: number;
  toggle: () => void;
  seek: (f: number) => void;
}

export default function Scrubber({ playing, progress, toggle, seek }: ScrubberProps) {
  return (
    <div className="timeline">
      <button id="play" type="button" onClick={toggle}>
        {playing ? "Pause" : "Play"}
      </button>
      <input
        id="scrub"
        type="range"
        min={0}
        max={1000}
        step={1}
        value={Math.round(progress * 1000)}
        onChange={(e) => seek(Number(e.target.value) / 1000)}
        aria-label="Mission timeline scrubber"
      />
    </div>
  );
}
