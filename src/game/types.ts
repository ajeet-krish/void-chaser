// Shared game data contract. Physics values are always real km and km/s.
// Scene units are corridor units, not physical kilometers; distance converts via UNITS_PER_KM in src/game/runner.ts.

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

export type CalloutKind = "combo" | "nearmiss" | "bounty" | "shield" | "";

export interface ShipTrait {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly latSpeedMult: number;
  readonly slowmoDurationMult: number;
  readonly coinRadiusBonus: number;
  readonly coinValueBonus: number;
  readonly iFramesBonusS: number;
  readonly nearMissMult: number;
}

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
  /** Hull points remaining; the run ends at 0. */
  hp: number;
  /** Seconds of invulnerability left after a hull hit. */
  iFramesS: number;
  /** Seconds of slow-motion remaining (forward speed at 0.45x). */
  slowmoRemainingS: number;
  /** True while a shield charge is held; every run starts with one, a hostile hit consumes it instead of crashing, and a shield pickup recharges it. */
  shield: boolean;
  /** Visual bank angle in radians, roll derived from lateral velocity. */
  bank: number;
  /** Active crystal streak count. */
  combo: number;
  /** Active crystal multiplier (1 to 4). */
  comboMultiplier: number;
  /** Seconds remaining before combo resets. */
  comboTimerS: number;
  /** Extra points earned from combos, near misses, and bounties. */
  bonusScore: number;
  /** Count of near-miss grazes in the current run. */
  nearMissCount: number;
  /** Monotonic id for the latest HUD callout. */
  lastCalloutId: number;
  /** Short HUD callout text. */
  lastCalloutText: string;
  /** Semantic kind for HUD callout styling. */
  lastCalloutKind: CalloutKind;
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
  /** Hull points remaining; the run ends at 0. */
  hp: number;
  /** Seconds of invulnerability left after a hull hit. */
  iFramesS: number;
  /** Seconds of slow-motion remaining (forward speed at 0.45x). */
  slowmoRemainingS: number;
  /** True while a shield charge is held. Every run starts with one, a hostile
   *  hit consumes it instead of crashing, and a shield pickup recharges it. */
  shield: boolean;
  bank: number;
  combo: number;
  comboMultiplier: number;
  comboTimerS: number;
  bonusScore: number;
  nearMissCount: number;
  lastCalloutId: number;
  lastCalloutText: string;
  lastCalloutKind: CalloutKind;
}
// Obstacle and stream contract (Phase 5.2)

/** Obstacle and collectible kinds. Asteroid, satellite and debris are hostile
 *  (cost a hull point on contact unless shielded); coin, shield, slowmo and
 *  repair are collectibles that never end the run. This hostile/collectible
 *  split is asserted by a helper in src/game/stream.ts. */
export type ObstacleKind = "asteroid" | "satellite" | "debris" | "coin" | "shield" | "slowmo" | "repair";

/** One pooled obstacle instance in ship-relative corridor coordinates. */
export interface ObstacleRecord {
  /** Stable instance id, never reused while the instance is alive. */
  id: number;
  kind: ObstacleKind;
  /** Lateral position, corridor half width 6. */
  x: number;
  /** Vertical position, corridor half height 4. */
  y: number;
  /** Forward-relative position: negative is ahead, 0 is the ship plane. */
  z: number;
  /** Bounding sphere radius in corridor units. */
  radius: number;
  /** Fixed random orientation in radians for visual variety. */
  yaw: number;
  /** Fixed random tumble rate in radians per second. */
  spin: number;
  /** Distance reading when this instance was spawned, for respawn logic. */
  spawnDistance: number;
  /** True once this hostile obstacle has awarded a near-miss bonus. */
  nearMissed?: boolean;
}

/** Coalesced result of one collision sweep. At most one hit per tick. */
export interface HitEvent {
  kind: "hit";
  obstacleId: number;
  /** Corridor distance at which the hit occurred. */
  distance: number;
}

/** Collectible kinds: never end the run. For collectibles,
 *  ObstacleRecord.radius carries the pickup radius (collectibles use 1.1,
 *  which doubles as the pickup reach). */
export type CollectKind = "coin" | "shield" | "slowmo" | "repair";

/** Kinds that end the run on contact. */
export type HostileKind = "asteroid" | "satellite" | "debris";

// Phase 5.2 shared simulation shapes: stream state and collision motion.
// Owned here per the single shared-shape rule; module implementations import these.

/** Mutable stream state. `pool` holds every record ever used, the live ones
 *  occupy `active[0, activeCount)`, and `free` is the LIFO free list that
 *  feeds the next row. */
export interface StreamState {
  /** Seed this stream was last reset with. */
  seed: number;
  /** mulberry32 state; all randomness flows through it. */
  rngState: number;
  /** Path distance at which the next row will be generated. */
  nextRowDistance: number;
  /** Distance observed by the previous advanceStream call. */
  lastDistance: number;
  /** Live prefix length of `active`. */
  activeCount: number;
  /** Next obstacle id to hand out. */
  idCounter: number;
  /** Fixed pool of POOL_CAPACITY records; never grows or shrinks. */
  pool: ObstacleRecord[];
  /** Live references in [0, activeCount); slots beyond hold stale refs. */
  active: ObstacleRecord[];
  /** Free list of records available to the next generated row. */
  free: ObstacleRecord[];
  /** True when the most recent generated row blocked two columns. */
  previousRowBlockedTwo: boolean;
  /** Rows generated since the last slow-mo cell was placed. Drives the rule that slow-mo cells never appear on consecutive dressing opportunities. */
  rowsSinceSlowmo: number;
  /** Rows generated since the last shield ring was placed. Mirrors
   *  rowsSinceSlowmo: shields never appear on consecutive dressing
   *  opportunities and need a longer cooldown. */
  rowsSinceShield: number;
  /** Rows generated since the last repair cell was placed. */
  rowsSinceRepair: number;
}

/** Ship and obstacle motion for a single simulation frame. */
export interface FrameMotion {
  /** Ship lateral start and end (x, y) during this frame; z stays 0. */
  shipX0: number;
  shipY0: number;
  shipX1: number;
  shipY1: number;
  /** Obstacle z movement during this frame (positive, toward the ship). */
  dz: number;
  /** Runner distance at frame start, in corridor units. */
  distance0: number;
  /** Runner distance at frame end, usually distance0 + dz. */
  distance1: number;
}
// Stage contract (Phase 5.7 Galaxy Atlas)

/** How a galaxy's sky is composed by the SpaceBackdrop painter. */
export type GalaxyComposition = "spiral" | "ring" | "dustlane" | "twin";

/** Named hex colors for one galaxy's sky. */
export interface StagePalette {
  /** Deepest background fill. */
  base: string;
  /** Three nebula cloud colors, from faintest to most saturated. */
  clouds: [string, string, string];
  /** Bright core glow color. */
  core: string;
  /** Spiral arm or ring dot color. */
  arm: string;
  /** Star dot tint used for most stars. */
  starTint: string;
}

/** One galaxy in the endless run. Distances are corridor units. */
export interface StageConfig {
  id: string;
  name: string;
  /** Seed for the deterministic sky painter. */
  seed: number;
  /** Distance at which this galaxy becomes current. Monotonic across the catalog. */
  milestoneDistance: number;
  composition: GalaxyComposition;
  palette: StagePalette;
}

/** Live stage progression state, shared by backdrop, HUD and the rig. */
export interface StageState {
  /** Index into the stage catalog. */
  index: number;
  /** Previous index during a transition, equals index when settled. */
  prevIndex: number;
  /** Seconds elapsed in the current transition. */
  transitionT: number;
}

/** Kinds with a GLB in public/models; shield, slowmo and repair stay procedural
 *  primitives for now. */
export type ModelKind = "asteroid" | "satellite" | "debris" | "coin";

// Run report contract (Phase 5.7 C, Santai Tier A)

/** Summary of one completed run, shown in the Console and copied as text. */
export interface RunStats {
  /** Corridor units flown. */
  distance: number;
  coins: number;
  /** Index into the galaxy catalog reached at the end of the run. */
  galaxyIndex: number;
  /** Seconds spent flying. */
  timeS: number;
  /** Highest forward speed reached during the run (corridor units per second). */
  topSpeed: number;
  /** Distinct hostile kinds that appeared in view during the run. */
  hostileKindsSeen: string[];
  /** Shield charges consumed by absorbed hits. */
  shieldsUsed: number;
  /** Whether a shield charge was held when the run ended. */
  shieldRemaining: boolean;
  /** ISO date the run ended. */
  endedAt: string;
  /** Selected ship id and name for the run. */
  shipId?: string;
  shipName?: string;
  /** Peak crystal combo streak reached during the run. */
  maxCombo?: number;
  /** Total near-miss grazes scored during the run. */
  nearMisses?: number;
  /** Total bonus points from combos, near misses, and bounties. */
  bonusScore?: number;
  /** Total unshielded hull hits taken. */
  hitsTaken?: number;
  /** Number of slow-motion pickups activated. */
  slowmoUsed?: number;
  /** Number of bounties completed during this run. */
  bountiesCompleted?: number;
  /** Final hostile kind that ended the run, if any. */
  causeOfCrash?: HostileKind | null;
}

export interface BountyDef {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly metric: "coins" | "distance" | "nearMisses" | "maxCombo" | "galaxyIndex" | "shieldedDistance";
  readonly target: number;
  readonly reward: number;
}

export interface BountyProgress extends BountyDef {
  current: number;
  completed: boolean;
}

export interface TacticalDebrief {
  grade: "S" | "A" | "B" | "C";
  headline: string;
  insights: string[];
  nextAction: string;
  generatedAt: string;
}

// Leaderboard contract (round 4, arcade top 10)

/** One arcade leaderboard row. Supports both global API and localStorage fallback. */
export interface LeaderboardEntry {
  /** Optional unique id for global arcade history rows. */
  id?: string;
  /** Pilot name, 1 to 12 characters after trimming. */
  name: string;
  score: number;
  /** Optional ship id flown on that run. */
  shipId?: string;
  /** Optional galaxy name reached on that run. */
  galaxy?: string;
  /** ISO date the score was set. */
  date: string;
}
