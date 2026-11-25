export type MissionConfig = [
  dest: number,
  thrustKn: number,
  propKg: number,
  angleDeg: number,
  staging: 0 | 1,
];

export interface MissionRow {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  m: number;
  stage: number;
  throttle: number;
}

export interface MissionSummary {
  status: number;
  fuelLeftFrac: number;
  peakAltKm: number;
  minDistKm: number;
  tofS: number;
  arrivalSpeedKms: number;
}

export interface MissionResult {
  summary: MissionSummary;
  rows: MissionRow[];
}
