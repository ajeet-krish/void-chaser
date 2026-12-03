// Deterministic post-run tactical debrief grounded in RunStats telemetry.

import type { RunStats, TacticalDebrief } from "./types";
import { STAGE_CATALOG } from "./stages";
import { scoreFor } from "./score";

function gradeForRun(score: number, nearMisses: number, maxCombo: number): "S" | "A" | "B" | "C" {
  const composite = score + nearMisses * 60 + maxCombo * 40;
  if (composite >= 4200) return "S";
  if (composite >= 2000) return "A";
  if (composite >= 800) return "B";
  return "C";
}

/**
 * Generates a concise, actionable post-run tactical debrief from completed RunStats.
 */
export function generateTacticalDebrief(stats: RunStats): TacticalDebrief {
  const distance = Math.floor(Number.isFinite(stats.distance) ? stats.distance : 0);
  const coins = Math.floor(Number.isFinite(stats.coins) ? stats.coins : 0);
  const bonus = Math.floor(stats.bonusScore ?? 0);
  const totalScore = scoreFor(distance, coins, bonus);
  const nearMisses = stats.nearMisses ?? 0;
  const maxCombo = stats.maxCombo ?? 0;
  const slowmoUsed = stats.slowmoUsed ?? 0;
  const shipName = stats.shipName ?? "your vessel";
  const stageIdx = Math.min(Math.max(0, Math.trunc(stats.galaxyIndex)), STAGE_CATALOG.length - 1);
  const currentGalaxy = STAGE_CATALOG[stageIdx]?.name ?? "Violet Drift";
  const nextStage = STAGE_CATALOG[stageIdx + 1];

  const grade = gradeForRun(totalScore, nearMisses, maxCombo);
  const headline = `Grade ${grade} Run: ${totalScore.toLocaleString()} pts in ${shipName} (${currentGalaxy})`;

  const insights: string[] = [];

  if (stats.causeOfCrash) {
    insights.push(
      `Hull breached by ${stats.causeOfCrash} at ${distance} km (${stats.shieldsUsed} shield absorb${stats.shieldsUsed === 1 ? "" : "s"}).`,
    );
  } else {
    insights.push(
      `Covered ${distance} km in ${stats.timeS.toFixed(1)}s at up to ${Math.round(stats.topSpeed)} u/s.`,
    );
  }

  if (maxCombo >= 6) {
    insights.push(
      `Strong crystal routing: hit a ${maxCombo}-crystal streak (+${bonus} total bonus pts).`,
    );
  } else {
    insights.push(
      `Peak crystal streak was ${maxCombo}. Chaining 3+ crystals within 2.5s unlocks 2x to 4x multipliers.`,
    );
  }

  if (slowmoUsed === 0 && distance > 600) {
    insights.push(
      "Zero slow-motion cells triggered. Grab purple dodecahedrons before dense two-block rows.",
    );
  } else if (nearMisses >= 3) {
    insights.push(
      `Sharp dodging: ${nearMisses} near-miss grazes banked extra risk-reward points.`,
    );
  } else {
    insights.push(
      "Graze obstacles closely without colliding to bank +25 NEAR MISS bonuses.",
    );
  }

  let nextAction = "Try Rae the Red Panda for +0.65 crystal reach or Fernando for +15% agility.";
  if (nextStage) {
    const gap = Math.max(0, nextStage.milestoneDistance - distance);
    nextAction = `Target ${nextStage.name} next: ${gap} km away from your last run.`;
  }

  return {
    grade,
    headline,
    insights,
    nextAction,
    generatedAt: new Date().toISOString(),
  };
}

export function formatDebriefText(debrief: TacticalDebrief): string {
  return [
    debrief.headline,
    ...debrief.insights.map((line) => `- ${line}`),
    `Next: ${debrief.nextAction}`,
  ].join("\n");
}
