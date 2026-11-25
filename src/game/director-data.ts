// Baked Flight Director content generated from Santai agent 366 and grounded
// in Santai knowledge base 835.

import type { AgentAnswer, MissionCard } from "./types";

export const DIRECTOR_META = { agentId: "366", model: "claude-haiku-5-5", kbId: "835", agentUrl: "https://hub.sant.ai/agents/366", kbUrl: "https://hub.sant.ai/base/835", generatedAt: "2026-11-25" } as const;

export const BAKED_ANSWERS: AgentAnswer[] = [
  {
    id: "iss-what",
    intent: "object",
    objectId: "25544",
    question: "What am I looking at?",
    answers: ["The ISS is a real, crewed space station in low Earth orbit. In Starfarer its path comes from real CelesTrak orbit data, propagated with SGP4, so it is not a staged object. Try the telemetry panel for its live position."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "mars-red",
    intent: "body",
    bodyId: "mars",
    question: "Why is Mars red?",
    answers: ["Mars is red because its surface is covered in dust and rock rich in iron oxide, essentially rust. The iron minerals soak up blue light and reflect reds and oranges. Next time you warp to Mars, compare its surface color with Earth's blue and green."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "sat-vs-debris",
    intent: "general",
    question: "What is the difference between a satellite and space debris?",
    answers: ["A satellite is an object deliberately placed in orbit that usually does a job, like relaying signals or taking pictures. Space debris is anything in orbit that no longer serves a purpose, such as dead satellites, spent rocket stages, or fragments from collisions. In Starfarer the satellites come from real CelesTrak data and debris beyond the catalog is generated."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "iss-speed",
    intent: "object",
    objectId: "25544",
    question: "How fast does the ISS move and why does it not fall down?",
    answers: ["The ISS moves at about 7.7 km/s, roughly 27,600 km/h, circling Earth about every 92 minutes at around 400 km up. It does not fall because it is moving sideways so fast that Earth's surface curves away beneath it as it drops. Try flying a ship at a low speed and then a higher one to see how the arc changes."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "real-physics",
    intent: "general",
    question: "Is the physics in Starfarer real or is it a game trick?",
    answers: ["The core physics is real: a Rust kernel compiled to WebAssembly integrates motion with fourth order Runge Kutta, using Earth's parameter 398600.4418 km cubed per second squared and radius 6371 km. Satellites use real CelesTrak data and SGP4. The staged parts are the logarithmic distance compression, warp as time compression, point mass bodies, and procedural debris."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "moon-arrival",
    intent: "body",
    bodyId: "moon",
    question: "What should I look for when I arrive at the Moon?",
    answers: ["Keep an eye on your distance and approach speed in the telemetry panel as you near the Moon. Select the Moon as your target and check what its inspection shows before you start your warp."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "saturn-rings",
    intent: "body",
    bodyId: "saturn",
    question: "Why does Saturn have rings?",
    answers: ["Saturn's rings are mostly water ice, from dust grains to boulders. The leading idea is that they formed from a moon or icy body torn apart by Saturn's gravity. Starfarer models Saturn as a point mass, so the rings are visual rather than simulated."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "transfer-window",
    intent: "general",
    question: "What is a transfer window and why does it matter for reaching Mars?",
    answers: ["A transfer window is the short period when Earth and Mars are lined up so a ship can take the cheapest ballistic arc, needing the least fuel. Launching outside that window takes far more energy or a much longer trip. In Starfarer warp is time compression on a computed arc, so the arc shape is the part that resembles a real transfer."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "great-red-spot",
    intent: "body",
    bodyId: "jupiter",
    question: "What is Jupiter's Great Red Spot?",
    answers: ["The Great Red Spot is a giant long lived storm in Jupiter's southern hemisphere, observed for well over a century and wider than Earth, though it has been shrinking. Starfarer treats Jupiter as a point mass, so the spot is a real feature of the planet rather than something the flight model simulates."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "assists",
    intent: "general",
    question: "How should I use the prograde and retrograde flight assists?",
    answers: ["Prograde burns along your direction of travel to speed up and raise your orbit. Retrograde burns against it to slow down and lower it. Try a small prograde nudge near Earth and watch how your path changes."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
  {
    id: "ellipse",
    intent: "general",
    question: "Why does my orbit become elliptical after a burn?",
    answers: ["A burn changes your speed at one point, and gravity keeps pulling the same way, so your path bends into an ellipse unless the new speed exactly matches a circle at that height. Speeding up pushes the far side out, slowing down drops it in. The Rust kernel computes that path with Earth's gravity constant, 398600.4418 km cubed per second squared."],
    sourceAgentId: "366",
    sourceModel: "claude-haiku-5-5",
    generatedAt: "2026-11-25",
    kbId: "835",
  },
];

export const FALLBACK_ANSWER: AgentAnswer = {
  id: "fallback",
  intent: "general",
  question: "fallback",
  answers: ["I do not have a field note for that one. What I can tell you is that the physics underneath is real, the distances are compressed for display, and you can inspect any object by selecting it. Try asking about a body or a satellite you can see."],
  sourceAgentId: "366",
  sourceModel: "claude-haiku-5-5",
  generatedAt: "2026-11-25",
  kbId: "835",
};

export const MISSION_CARD: MissionCard = {
  id: "first-light-survey",
  title: "First Light Survey",
  summary: "A short shakedown cruise for a new bridge crew.",
  steps: ["Warp to the Moon", "Inspect the International Space Station", "Log one discovery in the field notes"],
  sourceWorkflowId: "836",
  publishedAt: "2026-11-25",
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
