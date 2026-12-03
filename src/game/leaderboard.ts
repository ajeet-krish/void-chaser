/**
 * Arcade Top 10 leaderboard: supports global online persistence via /api/leaderboard
 * with automatic localStorage + session-memory fallback when offline.
 * Keeps every qualifying run in Top 10 history (retro arcade machine style).
 */

import type { LeaderboardEntry } from "./types";

const LEADERBOARD_KEY = "void-chaser:leaderboard";
const MAX_ENTRIES = 10;
const MAX_NAME_LENGTH = 12;
const API_TIMEOUT_MS = 4000;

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
 * Adds a score under a pilot name and persists the updated top 10 locally.
 * Retro arcade style: keeps every qualifying run in top 10 history.
 */
export function addEntry(
  name: string,
  score: number,
  meta?: { shipId?: string; galaxy?: string }
): { board: LeaderboardEntry[]; rank: number } | null {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
    return null;
  }
  if (!Number.isFinite(score) || score < 0) {
    return null;
  }

  const entryId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry: LeaderboardEntry = {
    id: entryId,
    name: trimmed,
    score: Math.floor(score),
    ...(meta?.shipId ? { shipId: meta.shipId } : {}),
    ...(meta?.galaxy ? { galaxy: meta.galaxy } : {}),
    date: new Date().toISOString(),
  };
  const rows = memoryBoard.slice();
  rows.push(entry);
  sortDescending(rows);
  memoryBoard = rows.slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(memoryBoard));
  } catch {
    // Storage unavailable; session memory already holds the update.
  }

  const rank = memoryBoard.findIndex((row) => row.id === entryId);
  if (rank < 0) {
    return null;
  }
  return { board: memoryBoard.slice(), rank: rank + 1 };
}

/** Fetches the global Top 10 from /api/leaderboard, falling back to localStorage. */
export async function fetchGlobalBoard(): Promise<{ entries: LeaderboardEntry[]; source: "global" | "local" }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    const res = await fetch("/api/leaderboard", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data: unknown = await res.json();
      if (typeof data === "object" && data !== null && Array.isArray((data as { entries?: unknown }).entries)) {
        const rows = (data as { entries: unknown[] }).entries.filter(isValidEntry);
        sortDescending(rows);
        return { entries: rows.slice(0, MAX_ENTRIES), source: "global" };
      }
    }
  } catch {
    // Offline or timeout; fall back to local board.
  }
  return { entries: loadBoard(), source: "local" };
}

/** Submits a score to /api/leaderboard and also records it locally as a fallback. */
export async function submitGlobalScore(payload: {
  name: string;
  score: number;
  shipId?: string;
  galaxy?: string;
}): Promise<{ entries: LeaderboardEntry[]; rank: number | null; source: "global" | "local" }> {
  const localResult = addEntry(payload.name, payload.score, {
    shipId: payload.shipId,
    galaxy: payload.galaxy,
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    const res = await fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        entries?: unknown[];
        rank?: number | null;
      };
      if (Array.isArray(data.entries)) {
        const rows = data.entries.filter(isValidEntry);
        sortDescending(rows);
        return {
          entries: rows.slice(0, MAX_ENTRIES),
          rank: typeof data.rank === "number" ? data.rank : null,
          source: "global",
        };
      }
    }
  } catch {
    // Offline or timeout; local fallback already recorded.
  }

  return {
    entries: localResult?.board ?? loadBoard(),
    rank: localResult?.rank ?? null,
    source: "local",
  };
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
