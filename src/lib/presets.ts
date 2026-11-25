import { MissionConfig } from "./types";

export const PRESETS: Record<string, MissionConfig> = {
  orbit: [0, 1800, 88000, 5, 1],
  moon: [1, 5500, 160000, 10, 1],
  mars: [2, 6000, 200000, 10, 1],
  deep: [3, 6000, 200000, 10, 1],
  fallback: [0, 2000, 30000, 10, 1]
};

export const DEFAULT_CFG: MissionConfig = [0, 1800, 88000, 5, 1];

export const DEST_NAMES = ["Reach orbit", "To the Moon", "Escape Earth", "Deep space"];
