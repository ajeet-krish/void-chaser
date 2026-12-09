import { NextRequest, NextResponse } from "next/server";
import type { LeaderboardEntry } from "../../../src/game/types";
import {
  LEADERBOARD_NAME_MAX,
  LEADERBOARD_SCORE_MAX,
  LeaderboardUnavailableError,
  readGlobalLeaderboard,
  submitLeaderboardEntry,
} from "../../../src/lib/leaderboard-store";

export const runtime = "nodejs";

export async function GET() {
  try {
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
  } catch (error) {
    if (!(error instanceof LeaderboardUnavailableError)) {
      throw error;
    }
    return NextResponse.json(
      { error: "Leaderboard temporarily unavailable" },
      { status: 503 },
    );
  }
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

  try {
    // Retro arcade rule: keep every qualifying run in top 10 history.
    const result = await submitLeaderboardEntry(entry);

    return NextResponse.json(
      {
        entries: result.entries,
        rank: result.rank,
        saved: result.saved,
        source: "global",
      },
      { status: result.saved ? 201 : 200 },
    );
  } catch (error) {
    if (!(error instanceof LeaderboardUnavailableError)) {
      throw error;
    }
    return NextResponse.json(
      { error: "Leaderboard temporarily unavailable" },
      { status: 503 },
    );
  }
}
