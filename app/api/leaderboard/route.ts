import { NextRequest, NextResponse } from "next/server";
import type { LeaderboardEntry } from "../../../src/game/types";
import {
  LEADERBOARD_LIMIT,
  LEADERBOARD_NAME_MAX,
  LEADERBOARD_SCORE_MAX,
  readGlobalLeaderboard,
  writeGlobalLeaderboard,
} from "../../../src/lib/leaderboard-store";

export const runtime = "nodejs";

export async function GET() {
  const entries = await readGlobalLeaderboard();
  return NextResponse.json(
    {
      entries,
      source: "global",
      updatedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Expected JSON object" }, { status: 400 });
  }

  const input = body as { name?: unknown; score?: unknown; shipId?: unknown; galaxy?: unknown };
  const rawName = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (rawName.length < 1 || rawName.length > LEADERBOARD_NAME_MAX) {
    return NextResponse.json({ error: "Pilot name must be 1 to 12 characters" }, { status: 400 });
  }

  if (
    typeof input.score !== "number"
    || !Number.isFinite(input.score)
    || input.score < 0
    || input.score > LEADERBOARD_SCORE_MAX
  ) {
    return NextResponse.json({ error: "Invalid score" }, { status: 400 });
  }

  const score = Math.floor(input.score);
  const now = new Date().toISOString();
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const entry: LeaderboardEntry = {
    id,
    name: rawName,
    score,
    ...(typeof input.shipId === "string" && input.shipId.trim().length > 0
      ? { shipId: input.shipId.trim().slice(0, 24) }
      : {}),
    ...(typeof input.galaxy === "string" && input.galaxy.trim().length > 0
      ? { galaxy: input.galaxy.trim().slice(0, 32) }
      : {}),
    date: now,
  };

  const current = await readGlobalLeaderboard();
  // Retro arcade rule: keep every qualifying run in top 10 history.
  const next = [...current, entry];
  next.sort((a, b) => b.score - a.score);
  const trimmed = next.slice(0, LEADERBOARD_LIMIT);
  const rankIdx = trimmed.findIndex((row) => row.id === id);

  if (rankIdx >= 0) {
    await writeGlobalLeaderboard(trimmed);
  }

  return NextResponse.json(
    {
      entries: trimmed,
      rank: rankIdx >= 0 ? rankIdx + 1 : null,
      saved: rankIdx >= 0,
      source: "global",
    },
    { status: rankIdx >= 0 ? 201 : 200 },
  );
}
