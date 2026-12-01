// Shared game data contract. Physics values are always real km and km/s.
// Scene units are derived only in src/lib/scale.ts.

/** Position and velocity triplets. Units are km for positions and km/s for
 *  velocities, expressed in the heliocentric ecliptic frame. */
export type Vec3 = [number, number, number];

export interface KeplerElements {
  aKm: number;
  e: number;
  iDeg: number;
  raanDeg: number;
  argPeriDeg: number;
  meanAnomalyDeg: number;
  epochS: number;
}

export type TextureTierName = "low" | "mid" | "high";

export interface TextureTier {
  tier: TextureTierName;
  url: string;
  width: number;
  height: number;
}

export interface BodyDef {
  id: string;
  name: string;
  kind: "star" | "planet" | "moon";
  radiusKm: number;
  muKm3s2: number;
  orbit: KeplerElements | null;
  rotationPeriodS: number;
  axialTiltDeg: number;
  textureKey: string;
  tiers: TextureTier[];
  color: string;
  ring?: { innerKm: number; outerKm: number; textureKey: string };
  credit: string;
  license: string;
}

export interface SatelliteRecord {
  id: string;
  name: string;
  noradId: number;
  group: string;
  epoch: string;
  line1: string;
  line2: string;
}

export interface DebrisFieldDef {
  id: string;
  name: string;
  count: number;
  seed: number;
  altitudeKm: [number, number];
  inclinationDeg: number;
  color: string;
}

export interface ShipState {
  posKm: Vec3;
  velKms: Vec3;
  massKg: number;
  fuelKg: number;
  throttle: number;
}

export type ControlIntent = "prograde" | "retrograde" | "target" | "none";

export type GameMode = "flight" | "warp" | "orbit";

export interface GameSnapshot {
  tS: number;
  ship: ShipState;
  targetId: string | null;
  hoverId: string | null;
  warp: number;
  mode: GameMode;
  assist: ControlIntent;
  discoveries: string[];
  missionId: string | null;
}

export interface GameEvent {
  id: string;
  tS: number;
  kind: "discovery" | "warp" | "scan" | "mission" | "director";
  label: string;
  detail: string;
}

export interface AgentAnswer {
  id: string;
  intent: string;
  bodyId?: string;
  objectId?: string;
  question: string;
  answers: string[];
  sourceAgentId: string;
  sourceModel: string;
  generatedAt: string;
  kbId: string;
}

export interface MissionCard {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  sourceWorkflowId: string;
  publishedAt: string;
}

export interface TransferPlan {
  fromId: string;
  toId: string;
  arcKm: Vec3[];
  deltaVDepartKms: number;
  deltaVArriveKms: number;
  tofS: number;
  caveats: string[];
}

export interface TextureManifestEntry {
  key: string;
  file: string;
  credit: string;
  license: string;
  sourceUrl: string;
}

export interface GameStore {
  get(): GameSnapshot;
  set(patch: Partial<GameSnapshot>): void;
  subscribe(listener: () => void): () => void;
}

// Endless runner contract (Phase 5.1)
// Corridor coordinates are scene units, not physical kilometers. The display
// conversion is declared in src/game/runner.ts and stated in the honesty panel.

export type RunState = "ready" | "flying" | "crashed";

/** Discrete steering command from keyboard input, one axis each. */
export type SteerIntent = { dx: -1 | 0 | 1; dy: -1 | 0 | 1 };

export interface RunnerSnapshot {
  state: RunState;
  /** Corridor units travelled since run start. */
  distance: number;
  /** Current forward speed in corridor units per second. */
  speed: number;
  /** Lateral position inside the corridor cross-section. */
  lateralX: number;
  lateralY: number;
  coins: number;
  score: number;
  bestScore: number;
  boostRemainingS: number;
  /** Visual bank angle in radians, roll derived from lateral velocity. */
  bank: number;
}

export interface RunnerStore {
  get(): RunnerSnapshot;
  subscribe(listener: () => void): () => void;
}

/** Mutable simulation state owned by src/game/runner.ts and read per frame by
 *  the scene rig. Never stored in React state. */
export interface Runner {
  state: RunState;
  /** Seconds elapsed in the current run, drives the speed ramp. */
  runT: number;
  distance: number;
  speed: number;
  lateralX: number;
  lateralY: number;
  /** Lateral velocities used for steering damping and bank derivation. */
  latVelX: number;
  latVelY: number;
  coins: number;
  score: number;
  bestScore: number;
  boostRemainingS: number;
  bank: number;
}
