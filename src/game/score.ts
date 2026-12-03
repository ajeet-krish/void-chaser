/**
 * Best score persistence for the endless runner.
 * Scores are kept in this device's browser storage only; there is no server.
 */

const BEST_KEY = "starfarer:bestScore";

let best = 0;

function isValidScore(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Returns the current session best score, starting from 0 when nothing is held yet.
 * A valid stored value can only raise the session best, never lower it, so the
 * session memory stays authoritative even when storage holds an older value.
 */
export function loadBest(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidScore(parsed) && parsed > best) {
        best = parsed;
      }
    }
  } catch {
    // Ignore storage failures; the in-memory value remains the fallback.
  }
  return best;
}

/** Persists the best score. Invalid or non-finite input is ignored. */
export function saveBest(score: number): void {
  if (!isValidScore(score) || score <= best) {
    return;
  }
  best = score;
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(score));
  } catch {
    // Ignore storage failures; the in-memory value is already updated.
  }
}

/** Current best score held in session memory (fallback when storage is unavailable). */
export function memoryBest(): number {
  return best;
}

/** Formula shared by the sim and tests: score equals distance floor plus 10 per coin plus any bonus points. */
export function scoreFor(distance: number, coins: number, bonusScore = 0): number {
  const safeDistance = Number.isFinite(distance) ? distance : 0;
  const safeCoins = Number.isFinite(coins) ? coins : 0;
  const safeBonus = Number.isFinite(bonusScore) ? bonusScore : 0;
  return Math.floor(safeDistance) + safeCoins * 10 + Math.floor(safeBonus);
}
