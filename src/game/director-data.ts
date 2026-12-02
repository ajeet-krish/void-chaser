// Baked Flight Director content generated from Santai agent 466 and grounded
// in Santai knowledge base 835 (endless-runner pages added 2026-12-01).

import type { AgentAnswer, MissionCard } from "./types";

export const DIRECTOR_META = { agentId: "466", model: "claude-haiku-5-5", kbId: "835", agentUrl: "https://hub.sant.ai/agents/466", kbUrl: "https://hub.sant.ai/base/835", generatedAt: "2026-12-01" } as const;

export const BAKED_ANSWERS: AgentAnswer[] = [
  {
    id: "q1-controls",
    intent: "controls",
    question: "How do I play Void Chaser? What are the controls?",
    answers: ["Steer with WASD or the arrow keys. The ship flies forward on its own, so you are dodging, not accelerating. Space launches a run, and R restarts after a crash. The Rules button in-game shows the full legend. Pickups: blue diamond crystal gives +10 score; purple dodecahedron slow motion: forward speed at 0.45x for 3.5 seconds; green sphere repair restores 1 hull point, only spawns when you are damaged; white ring is a shield that absorbs a hit with no damage (every run starts with one). Obstacles are asteroids, satellites and debris; each hit costs 1 hull point (3 total) and gives 1.2 seconds of invulnerability; a shield absorbs a hit with no damage. Score is distance flown plus 10 per crystal, best score saved in this browser. Galaxies change at 1,200, 3,200, 4,800, 6,000, 9,500, 14,000 and 20,000 distance."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q2-pickups",
    intent: "pickups",
    question: "What do the blue diamonds, green cubes and white rings do?",
    answers: ["Each pickup does one job, pilot. The green cube boost is gone, so the pickups are: blue diamond crystal gives +10 score; purple dodecahedron slow motion: forward speed at 0.45x for 3.5 seconds; green sphere repair restores 1 hull point, only spawns when you are damaged; white ring shield absorbs a hit with no damage. Every run starts with one shield. Each obstacle hit (asteroids, satellites, debris) costs 1 hull point (3 total) and gives 1.2 seconds of invulnerability; a shield absorbs a hit with no damage. Press R to restart after a crash. Score is floor(distance) plus 10 per crystal, and your best score is saved in your browser."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q3-crash-shield",
    intent: "physics",
    question: "What happens when I crash, and how does the shield work?",
    answers: ["When you hit an asteroid, satellite, or piece of debris, each hit costs 1 hull point (3 total) and gives 1.2 seconds of invulnerability; a shield absorbs a hit with no damage. Every run starts with one shield, and the white ring pickup is how you collect another. When your hull runs out the run ends; press R to restart. Your score is floor(distance) plus 10 per crystal, and your best score is saved in your browser."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q4-speed-ramp",
    intent: "physics",
    question: "Does the ship's speed change during a run? Explain the speed ramp and how the boost interacts with it.",
    answers: ["Yes, the ship speeds up over the run. Speed starts at 18 corridor units per second and climbs along speed(t) = 62 minus 44 times e to the minus t over 40, leveling off toward the cap of 62: near 46 at 40 seconds, near 56 at 80. There is no boost pickup anymore; purple dodecahedron slow motion: forward speed at 0.45x for 3.5 seconds, so a speed near 46 drops to roughly 21 and gives you more time to react."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q5-galaxies",
    intent: "stages",
    question: "What are the eight galaxies and what happens when I cross into one?",
    answers: ["Eight galaxies sit at distance milestones along your run: Violet Drift (0), where you start; Emerald Reach (1,200); Ember Wastes (3,200); Amber Shroud (4,800); Ice Hollow (6,000); Rose Cascade (9,500); Silver Veil (14,000); Event Horizon (20,000). When you cross a milestone, the ship plays a warp dive: the field of view kicks, a streak flare and flash fire, and an ENTERING banner appears. The transition is visual only; obstacles, pickups and your score do not change."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q6-scoring",
    intent: "scoring",
    question: "How is score calculated, and where is my best score kept?",
    answers: ["Score is floor(distance) plus 10 for each crystal you collect. So 1,234 units travelled with 7 crystals gives 1,234 plus 70, which is 1,304. Your best score is stored locally in your browser, so it stays on that device and browser. Clearing site data or switching browsers or devices will reset it."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q7-tips",
    intent: "tips",
    question: "Give me three tips for a longer run.",
    answers: ["Three tips for a longer run: 1. Save your shield. Every run starts with one, so keep it for a hit you cannot steer around. 2. Grab the blue diamond crystals. Each is worth 10 points, the same as 10 units of distance, so a short detour for a crystal often pays off. 3. Time your purple dodecahedron slow motion. It runs forward speed at 0.45x for 3.5 seconds; take it when the corridor ahead looks crowded, since you get more time to react."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q8-real-physics",
    intent: "physics",
    question: "Is the physics in Void Chaser real or is it a game trick?",
    answers: ["Forward flight is arcade kinematics, not the RK4 integrator. The Rust WASM RK4 kernel is still in the codebase and you can check it with the game's verify_kernel tool, but it is not in the run loop. Obstacles come from seeded procedural generation with mulberry32, not a population model. Planets drifting past are decoration from the catalog, not ephemerides, and they never collide. Distance uses the arcade units-per-km conversion, so the numbers are not physical kilometers."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
];

export const FALLBACK_ANSWER: AgentAnswer = {
  id: "fallback",
  intent: "general",
  question: "fallback",
  answers: ["I do not have a field note for that one. What I can tell you is that the ship flies forward on its own, score is distance plus 10 per crystal, and every run starts with one shield. Try asking about the pickups, the galaxies, or how the physics are staged."],
  sourceAgentId: "466",
  sourceModel: "claude-haiku-5-5",
  generatedAt: "2026-12-01",
  kbId: "835",
};

export const MISSION_CARD: MissionCard = {
  id: "deep-field-run",
  title: "Deep Field Run",
  summary: "A shakedown run past the Ember Wastes on a single shield.",
  steps: ["Launch with Space", "Collect 40 blue diamond crystals", "Reach the Ember Wastes at distance 3200"],
  sourceWorkflowId: "agent-466/chat-746",
  publishedAt: "2026-12-01",
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

function scoreEntry(entry: AgentAnswer, keywords: string[]): number {
  const haystack = `${entry.intent} ${entry.question}`.toLowerCase();
  let score = 0;
  for (const keyword of keywords) {
    if (haystack.includes(keyword)) {
      score += 1;
    }
  }
  return score;
}

/** Finds a baked field note for a question, preferring the selected body or
 *  object, then keyword scoring, and finally the fallback note. */
export function findAnswer(question: string, bodyId?: string, objectId?: string): AgentAnswer {
  const normalized = question.toLowerCase();
  if (bodyId !== undefined) {
    const bodyMatch = BAKED_ANSWERS.find((entry) => entry.bodyId === bodyId);
    if (bodyMatch !== undefined) {
      return bodyMatch;
    }
  }
  if (objectId !== undefined) {
    const objectMatch = BAKED_ANSWERS.find((entry) => entry.objectId === objectId);
    if (objectMatch !== undefined) {
      return objectMatch;
    }
  }
  const keywords = tokenize(normalized);
  let best: AgentAnswer | null = null;
  let bestScore = 0;
  for (const entry of BAKED_ANSWERS) {
    const score = scoreEntry(entry, keywords);
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  if (best !== null && bestScore > 0) {
    return best;
  }
  return FALLBACK_ANSWER;
}
