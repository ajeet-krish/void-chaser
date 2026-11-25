import { MissionResult, MissionRow, MissionSummary } from "./types";

export const SUMMARY_FLOATS = 6;
export const ROW_FLOATS = 8;

// Parses the kernel's flat Float64 buffer: 6 summary floats, then 8 floats per row.
export function parseKernelOutput(out: Float64Array): MissionResult {
  const summary = {
    status: out[0], fuelLeftFrac: out[1], peakAltKm: out[2],
    minDistKm: out[3], tofS: out[4], arrivalSpeedKms: out[5]
  } as MissionSummary;
  const rows: MissionRow[] = [];
  for (let i = SUMMARY_FLOATS; i + ROW_FLOATS <= out.length; i += ROW_FLOATS) {
    rows.push({
      t: out[i], x: out[i+1], y: out[i+2], vx: out[i+3], vy: out[i+4],
      m: out[i+5], stage: out[i+6], throttle: out[i+7]
    });
  }
  return { summary, rows };
}
