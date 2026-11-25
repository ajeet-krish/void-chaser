import { MissionRow } from "../lib/types";

export interface Sample {
  t: number; x: number; y: number; vx: number; vy: number;
  m: number; stage: number; throttle: number;
}

export const playback = {
  rows: [] as MissionRow[],
  duration: 26000,
  time: 0,
  playing: false,
  speed: 1,
  lastIndex: 0,
  setRows(rows: MissionRow[], durationMs: number): void {
    this.rows = rows; this.duration = durationMs; this.time = 0; this.lastIndex = 0;
  },
  advance(deltaMs: number): void {
    if (!this.playing || this.rows.length === 0) return;
    this.time = Math.min(this.duration, this.time + deltaMs * this.speed);
    if (this.time >= this.duration) this.playing = false;
  },
  progress(): number {
    return this.duration > 0 ? Math.min(1, this.time / this.duration) : 0;
  },
  index(): number {
    if (this.rows.length === 0) return 0;
    return Math.min(this.rows.length - 1, Math.floor(this.progress() * this.rows.length));
  },
  sample(): Sample {
    if (this.rows.length === 0) return { t:0,x:6371,y:0,vx:0,vy:0,m:88000,stage:1,throttle:0 };
    const i = this.index();
    const r = this.rows[i];
    return { t:r.t, x:r.x, y:r.y, vx:r.vx, vy:r.vy, m:r.m, stage:r.stage, throttle:r.throttle };
  },
  reset(): void { this.time = 0; this.playing = false; }
};
