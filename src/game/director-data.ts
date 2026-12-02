// Baked Flight Director content generated from Santai agent 466 and grounded
// in Santai knowledge base 835 (endless-runner pages added 2026-12-01).

import type { AgentAnswer, MissionCard } from "./types";

export const DIRECTOR_META = { agentId: "466", model: "claude-haiku-5-5", kbId: "835", agentUrl: "https://hub.sant.ai/agents/466", kbUrl: "https://hub.sant.ai/base/835", generatedAt: "2026-12-01" } as const;

export const BAKED_ANSWERS: AgentAnswer[] = [
  {
    id: "q1-controls",
    intent: "controls",
    question: "How do I play Starfarer? What are the controls?",
    answers: ["Steer with WASD or the arrow keys. The ship flies forward on its own, so you are dodging, not accelerating. Space launches a run, and R restarts after a crash. The Rules button in-game shows the full legend. Pickups: blue diamond coin gives +10 score, green cube gives 1.6x speed for 4 seconds, white ring is a shield that absorbs your next crash (every run starts with one). Obstacles are asteroids, satellites and debris; hitting one is fatal unless your shield absorbs it. Score is distance flown plus 10 per coin, best score saved in this browser. Galaxies change at 2,500, 5,500 and 9,000 distance."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q2-pickups",
    intent: "pickups",
    question: "What do the blue diamonds, green cubes and white rings do?",
    answers: ["Each pickup does one job, pilot: blue diamond coin gives +10 score; green cube boost gives 1.6x speed for 4 seconds; white ring shield absorbs the next crash and shatters the obstacle it hits. Every run starts with one shield. Obstacles (asteroids, satellites, debris) are fatal on contact unless a shield absorbs the hit. Press R to restart after a crash. Score is floor(distance) plus 10 per coin, and your best score is saved in your browser."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q3-crash-shield",
    intent: "physics",
    question: "What happens when I crash, and how does the shield work?",
    answers: ["When you hit an asteroid, satellite, or piece of debris, the run ends unless your shield absorbs the hit. If it does, the shield shatters the obstacle and you keep flying. Every run starts with one shield, and the white ring pickup is how you collect another. After a fatal crash, press R to restart. Your score is floor(distance) plus 10 per coin, and your best score is saved in your browser."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q4-speed-ramp",
    intent: "physics",
    question: "Does the ship's speed change during a run? Explain the speed ramp and how the boost interacts with it.",
    answers: ["Yes, the ship speeds up over the run. Speed starts at 18 corridor units per second and climbs along speed(t) = 62 minus 44 times e to the minus t over 40, leveling off toward the cap of 62: near 46 at 40 seconds, near 56 at 80. The green cube multiplies your current speed by 1.6 for 4 seconds, stacking on the ramp, so a boost at about 46 takes you to roughly 73."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q5-galaxies",
    intent: "stages",
    question: "What are the four galaxies and what happens when I cross into one?",
    answers: ["Four galaxies sit at distance milestones along your run: Violet Drift (0), where you start; Emerald Reach (2,500); Ember Wastes (5,500); Ice Hollow (9,000). When you cross a milestone, the ship plays a warp dive: the field of view kicks, a streak flare and flash fire, and an ENTERING banner appears. The transition is visual only; obstacles, pickups and your score do not change."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q6-scoring",
    intent: "scoring",
    question: "How is score calculated, and where is my best score kept?",
    answers: ["Score is floor(distance) plus 10 for each coin you collect. So 1,234 units travelled with 7 coins gives 1,234 plus 70, which is 1,304. Your best score is stored locally in your browser, so it stays on that device and browser. Clearing site data or switching browsers or devices will reset it."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q7-tips",
    intent: "tips",
    question: "Give me three tips for a longer run.",
    answers: ["Three tips for a longer run: 1. Save your shield. Every run starts with one, so keep it for a hit you cannot steer around. 2. Grab the blue diamond coins. Each is worth 10 points, the same as 10 units of distance, so a short detour for a coin often pays off. 3. Time your green cube boosts. They give 1.6x speed for 4 seconds; take them when the corridor ahead looks clear, since you will cover ground faster and have less time to react."],
    sourceAgentId: "466",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-12-01",
    kbId: "835",
  },
  {
    id: "q8-real-physics",
    intent: "physics",
    question: "Is the physics in Starfarer real or is it a game trick?",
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
  answers: ["I do not have a field note for that one. What I can tell you is that the ship flies forward on its own, score is distance plus 10 per coin, and every run starts with one shield. Try asking about the pickups, the galaxies, or how the physics are staged."],
  sourceAgentId: "466",
  sourceModel: "claude-haiku-5-5",
  generatedAt: "2026-12-01",
  kbId: "835",
};

export const MISSION_CARD: MissionCard = {
  id: "deep-field-run",
  title: "Deep Field Run",
  summary: "A shakedown run past the Ember Wastes on a single shield.",
  steps: ["Launch with Space", "Collect 40 blue diamond coins", "Reach the Ember Wastes at distance 5500"],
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
