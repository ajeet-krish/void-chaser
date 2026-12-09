/**
 * Blob-mode coverage for submitLeaderboardEntry's compare-and-set loop.
 *
 * The transport (leaderboard-blob) is mocked so the default suite, which has
 * no BLOB_READ_WRITE_TOKEN, still exercises the real retry, exhaustion, and
 * error propagation logic in leaderboard-store.ts. blobConfigured is forced
 * true in beforeEach so every test runs in Blob mode regardless of env.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./leaderboard-blob", () => ({
  blobConfigured: vi.fn(),
  blobReadRaw: vi.fn(),
  blobWriteCas: vi.fn(),
}));

import { blobConfigured, blobReadRaw, blobWriteCas } from "./leaderboard-blob";
import { LeaderboardUnavailableError, submitLeaderboardEntry } from "./leaderboard-store";

/** Builds a qualifying entry with sensible defaults so each test states only what it cares about. */
const entry = (id: string, score: number) => ({ id, name: "pilot", score, date: "2026-01-01" });

/** Builds an already ranked board (descending scores) from a score list. */
const board = (scores: number[]) =>
  scores.map((score, i) => ({ id: `p${i}`, name: `n${i}`, score, date: "2026-01-01" }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(blobConfigured).mockReturnValue(true);
});

describe("submitLeaderboardEntry blob compare-and-set loop", () => {
  it("creates a board from a missing blob on the happy path", async () => {
    vi.mocked(blobReadRaw).mockResolvedValue(null);
    vi.mocked(blobWriteCas).mockResolvedValue(true);

    const result = await submitLeaderboardEntry(entry("ace", 100));

    expect(result.saved).toBe(true);
    expect(result.rank).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].id).toBe("ace");

    expect(blobReadRaw).toHaveBeenCalledTimes(1);
    expect(blobWriteCas).toHaveBeenCalledTimes(1);

    const readPath = vi.mocked(blobReadRaw).mock.calls[0][0];
    expect(readPath).toMatch(/^void-chaser\/leaderboard-v1-.+\.json$/);
    expect(vi.mocked(blobWriteCas).mock.calls[0][0]).toBe(readPath);
    expect(blobWriteCas).toHaveBeenCalledWith(readPath, null, expect.stringContaining("ace"));
  });

  it("updates an existing board with the stored etag on the happy path", async () => {
    vi.mocked(blobReadRaw).mockResolvedValue({
      raw: JSON.stringify(board([50, 40])),
      etag: "e1",
    });
    vi.mocked(blobWriteCas).mockResolvedValue(true);

    const result = await submitLeaderboardEntry(entry("ace", 100));

    expect(result.saved).toBe(true);
    expect(result.rank).toBe(1);
    expect(result.entries).toHaveLength(3);
    expect(blobReadRaw).toHaveBeenCalledTimes(1);
    expect(blobWriteCas).toHaveBeenCalledTimes(1);
    expect(blobWriteCas).toHaveBeenCalledWith(expect.any(String), "e1", expect.any(String));
  });

  it("retries once after a conflict and commits on the second attempt", async () => {
    const read = { raw: JSON.stringify(board([50, 40])), etag: "e1" };
    vi.mocked(blobReadRaw).mockResolvedValue(read);
    vi.mocked(blobWriteCas).mockResolvedValueOnce(false).mockResolvedValue(true);

    const result = await submitLeaderboardEntry(entry("ace", 100));

    expect(result.saved).toBe(true);
    expect(result.rank).toBe(1);
    expect(blobWriteCas).toHaveBeenCalledTimes(2);
    expect(blobReadRaw).toHaveBeenCalledTimes(2);
    expect(blobWriteCas).toHaveBeenNthCalledWith(1, expect.any(String), "e1", expect.any(String));
    expect(blobWriteCas).toHaveBeenNthCalledWith(2, expect.any(String), "e1", expect.any(String));
  });

  it("reports saved false after exhausting all three write retries", async () => {
    // Loop reads qualify the entry (null board) so all three attempts try to
    // write; only the final read supplies the reported board.
    const finalBoard = board([300, 200, 100]);
    vi.mocked(blobReadRaw)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ raw: JSON.stringify(finalBoard), etag: "e-final" });
    vi.mocked(blobWriteCas).mockResolvedValue(false);

    const result = await submitLeaderboardEntry(entry("ace", 100));

    expect(result.saved).toBe(false);
    expect(result.rank).toBeNull();
    expect(blobWriteCas).toHaveBeenCalledTimes(3);
    expect(blobReadRaw).toHaveBeenCalledTimes(4);
    expect(result.entries).toEqual(finalBoard);
    expect(result.entries.some((row) => row.id === "ace")).toBe(false);
  });

  it("skips the write entirely for a non-qualifying entry", async () => {
    const full = board([1000, 900, 800, 700, 600, 500, 400, 300, 200, 100]);
    vi.mocked(blobReadRaw).mockResolvedValue({ raw: JSON.stringify(full), etag: "e1" });

    const result = await submitLeaderboardEntry(entry("low", 1));

    expect(result.saved).toBe(false);
    expect(result.rank).toBeNull();
    expect(result.entries).toHaveLength(10);
    expect(result.entries.some((row) => row.id === "low")).toBe(false);
    expect(blobWriteCas).not.toHaveBeenCalled();
    expect(blobReadRaw).toHaveBeenCalledTimes(1);
  });

  it("propagates a read failure as LeaderboardUnavailableError without writing", async () => {
    vi.mocked(blobReadRaw).mockRejectedValue(new LeaderboardUnavailableError());

    await expect(submitLeaderboardEntry(entry("ace", 100))).rejects.toBeInstanceOf(
      LeaderboardUnavailableError,
    );
    expect(blobWriteCas).not.toHaveBeenCalled();
  });

  it("propagates a write failure as LeaderboardUnavailableError instead of saved false", async () => {
    vi.mocked(blobReadRaw).mockResolvedValue({ raw: "[]", etag: "e0" });
    vi.mocked(blobWriteCas).mockRejectedValue(new LeaderboardUnavailableError());

    await expect(submitLeaderboardEntry(entry("ace", 100))).rejects.toBeInstanceOf(
      LeaderboardUnavailableError,
    );
    expect(blobReadRaw).toHaveBeenCalledTimes(1);
  });
});
