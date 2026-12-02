/**
 * Device-local arcade top 10; scores stay in this device's browser storage and
 * are submitted separately to the Santai hub (no accounts).
 */

import type { LeaderboardEntry } from "./types";

const LEADERBOARD_KEY = "void-chaser:leaderboard";
const MAX_ENTRIES = 10;
const MAX_NAME_LENGTH = 12;

/** Session-memory board; the fallback whenever storage is missing or corrupt. */
let memoryBoard: LeaderboardEntry[] = [];

function isValidEntry(value: unknown): value is LeaderboardEntry {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const row = value as { name?: unknown; score?: unknown; date?: unknown };
  if (typeof row.name !== "string") {
    return false;
  }
  const nameLength = row.name.trim().length;
  return (
    nameLength >= 1 &&
    nameLength <= MAX_NAME_LENGTH &&
    typeof row.score === "number" &&
    Number.isFinite(row.score) &&
    row.score >= 0 &&
    typeof row.date === "string"
  );
}

/** Highest score first; the engine's stable sort keeps ties in insertion order. */
function sortDescending(board: LeaderboardEntry[]): void {
  board.sort((a, b) => b.score - a.score);
}

/**
 * Loads the stored top 10 into session memory and returns a copy of the board.
 * Storage failures, corrupt JSON and non-array payloads fall back to the
 * session-memory copy, which starts empty. Never throws.
 */
export function loadBoard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const rows = parsed.filter(isValidEntry);
        sortDescending(rows);
        memoryBoard = rows.slice(0, MAX_ENTRIES);
      }
    }
  } catch {
    // Storage unavailable or corrupt; session memory stays authoritative.
  }
  return memoryBoard.slice();
}

/**
 * Adds a score under a pilot name and persists the updated top 10. A repeated
 * name keeps only its higher score. Returns the final board and the 1-based
 * rank of that name's row, or null when the name or score is invalid or the
 * score did not survive the ten-entry cap.
 */
export function addEntry(
  name: string,
  score: number
): { board: LeaderboardEntry[]; rank: number } | null {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
    return null;
  }
  if (!Number.isFinite(score) || score < 0) {
    return null;
  }

  const entry: LeaderboardEntry = {
    name: trimmed,
    score,
    date: new Date().toISOString(),
  };
  const rows = memoryBoard.slice();
  const existingIndex = rows.findIndex((row) => row.name === trimmed);
  if (existingIndex >= 0) {
    if (rows[existingIndex].score < score) {
      rows[existingIndex] = entry;
    }
  } else {
    rows.push(entry);
  }
  sortDescending(rows);
  memoryBoard = rows.slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(memoryBoard));
  } catch {
    // Storage unavailable; session memory already holds the update.
  }

  const rank = memoryBoard.findIndex((row) => row.name === trimmed);
  if (rank < 0) {
    return null;
  }
  return { board: memoryBoard.slice(), rank: rank + 1 };
}

/**
 * Renders the board as numbered rows with names padded for column alignment,
 * or the placeholder text when the board is empty.
 */
export function formatBoard(board: LeaderboardEntry[]): string {
  if (board.length === 0) {
    return "No scores yet.";
  }
  return board
    .map(
      (entry, index) =>
        `${index + 1}. ${entry.name.padEnd(MAX_NAME_LENGTH)} ${entry.score}`
    )
    .join("\n");
}
