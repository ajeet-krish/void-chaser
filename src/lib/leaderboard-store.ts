import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { LeaderboardEntry, LeaderboardSubmission } from "../game/types";
import { blobConfigured, blobReadRaw, blobWriteCas } from "./leaderboard-blob";

export const LEADERBOARD_LIMIT = 10;
export const LEADERBOARD_NAME_MAX = 12;
export const LEADERBOARD_SCORE_MAX = 1_000_000;

const DATA_PATH = path.join(process.cwd(), "data", "leaderboard.json");
const TMP_PATH = path.join(os.tmpdir(), "void-chaser-leaderboard.json");

/** Injectable file paths so tests never write into the repo. */
export interface FileStorePaths {
  dataPath: string;
  tmpPath: string;
}

const DEFAULT_PATHS: FileStorePaths = {
  dataPath: DATA_PATH,
  tmpPath: TMP_PATH,
};

/** Typed storage outage error. Routes map it to HTTP 503 with a generic message. */
export class LeaderboardUnavailableError extends Error {
  constructor(message = "Leaderboard temporarily unavailable", options?: { cause?: unknown }) {
    super(message, options);
    this.name = "LeaderboardUnavailableError";
  }
}

const BLOB_WRITE_RETRIES = 3;

/** One JSON blob per deployment environment so previews never touch the judged board. */
function leaderboardPathname(): string {
  return `void-chaser/leaderboard-v1-${process.env.VERCEL_ENV ?? "local"}.json`;
}

/** Parse a stored raw value into a normalized board; corrupted storage reads as empty. */
function parseStoredEntries(raw: string): LeaderboardEntry[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeEntries(parsed) : [];
  } catch {
    return [];
  }
}

let memoryEntries: LeaderboardEntry[] | null = null;

function isValidEntry(value: unknown): value is LeaderboardEntry {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const row = value as Partial<LeaderboardEntry>;
  if (typeof row.name !== "string") {
    return false;
  }
  const trimmed = row.name.trim();
  if (trimmed.length < 1 || trimmed.length > LEADERBOARD_NAME_MAX) {
    return false;
  }
  if (
    typeof row.score !== "number"
    || !Number.isFinite(row.score)
    || row.score < 0
    || row.score > LEADERBOARD_SCORE_MAX
  ) {
    return false;
  }
  return typeof row.date === "string" && row.date.length > 0;
}

export function normalizeEntries(rows: unknown[]): LeaderboardEntry[] {
  const valid = rows.filter(isValidEntry).map((row) => ({
    id: typeof row.id === "string" && row.id.length > 0 ? row.id : `${row.name}-${row.date}-${row.score}`,
    name: row.name.trim(),
    score: Math.floor(row.score),
    ...(typeof row.shipId === "string" && row.shipId.length > 0 ? { shipId: row.shipId.slice(0, 24) } : {}),
    ...(typeof row.galaxy === "string" && row.galaxy.length > 0 ? { galaxy: row.galaxy.slice(0, 32) } : {}),
    date: row.date,
  }));
  valid.sort((a, b) => b.score - a.score);
  return valid.slice(0, LEADERBOARD_LIMIT);
}

/**
 * Append an entry, keep the top 10 sorted by score descending, and report the
 * 1-based rank when the entry qualified. Rank uses identity matching on the
 * appended entry so duplicate or missing ids cannot misplace it. Pure so
 * vitest can pin the route's exact POST semantics.
 */
export function applySubmission(
  current: LeaderboardEntry[],
  entry: LeaderboardEntry,
): LeaderboardSubmission {
  const next = [...current, entry];
  next.sort((a, b) => b.score - a.score);
  const trimmed = next.slice(0, LEADERBOARD_LIMIT);
  const rankIdx = trimmed.findIndex((row) => row === entry);
  return {
    entries: trimmed,
    rank: rankIdx >= 0 ? rankIdx + 1 : null,
    saved: rankIdx >= 0,
  };
}

export async function readGlobalLeaderboard(paths: FileStorePaths = DEFAULT_PATHS): Promise<LeaderboardEntry[]> {
  if (blobConfigured()) {
    const read = await blobReadRaw(leaderboardPathname());
    return read !== null ? parseStoredEntries(read.raw) : [];
  }
  if (memoryEntries !== null) {
    return memoryEntries.slice();
  }
  for (const filePath of [paths.dataPath, paths.tmpPath]) {
    try {
      const raw = await fs.readFile(/*turbopackIgnore: true*/ filePath, "utf8");
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryEntries = normalizeEntries(parsed);
        return memoryEntries.slice();
      }
    } catch {
      // Try next storage location.
    }
  }
  memoryEntries = [];
  return [];
}

export async function writeGlobalLeaderboard(entries: LeaderboardEntry[], paths: FileStorePaths = DEFAULT_PATHS): Promise<void> {
  memoryEntries = entries.slice();
  const payload = JSON.stringify(entries, null, 2);
  for (const filePath of [paths.dataPath, paths.tmpPath]) {
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      const tmpTarget = `${filePath}.tmp`;
      await fs.writeFile(tmpTarget, payload, "utf8");
      await fs.rename(tmpTarget, filePath);
      return;
    } catch {
      // Fall back to os.tmpdir() if workspace directory is read-only.
    }
  }
}

/**
 * Submit one entry through the active backend. File mode: read, apply, write.
 * Blob mode: read-modify-write committed by an ETag compare-and-set via put
 * ifMatch (SDK 2.9.0 confirmed conditional writes at install time) with up
 * to BLOB_WRITE_RETRIES attempts; a conflict re-reads and recomputes, and
 * exhaustion reports saved: false honestly instead of a false success.
 * When Blob is configured it is the only backend: errors propagate as
 * LeaderboardUnavailableError and never fall back to files (no split-brain).
 */
export async function submitLeaderboardEntry(
  entry: LeaderboardEntry,
  paths: FileStorePaths = DEFAULT_PATHS,
): Promise<LeaderboardSubmission> {
  if (blobConfigured()) {
    const pathname = leaderboardPathname();
    for (let attempt = 0; attempt < BLOB_WRITE_RETRIES; attempt += 1) {
      const read = await blobReadRaw(pathname);
      const current = read !== null ? parseStoredEntries(read.raw) : [];
      const result = applySubmission(current, entry);
      if (!result.saved) {
        return result;
      }
      const committed = await blobWriteCas(
        pathname,
        read !== null ? read.etag : null,
        JSON.stringify(result.entries),
      );
      if (committed) {
        return result;
      }
    }
    const latest = await blobReadRaw(pathname);
    return {
      entries: latest !== null ? parseStoredEntries(latest.raw) : [],
      rank: null,
      saved: false,
    };
  }

  const current = await readGlobalLeaderboard(paths);
  const result = applySubmission(current, entry);
  if (result.saved) {
    await writeGlobalLeaderboard(result.entries, paths);
  }
  return result;
}
