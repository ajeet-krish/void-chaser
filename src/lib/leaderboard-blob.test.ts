/**
 * Tests for the Vercel Blob leaderboard transport (leaderboard-blob.ts).
 *
 * The blobConfigured suite always runs: it needs no credentials and guards
 * against a module-scope env freeze. The real store suite talks to Vercel
 * Blob and is skipped unless BLOB_READ_WRITE_TOKEN is present, so the
 * default suite stays green with no credentials.
 */

import { del } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { blobConfigured, blobReadRaw, blobWriteCas } from "./leaderboard-blob";

describe("blobConfigured", () => {
  let saved: string | undefined;

  beforeAll(() => {
    saved = process.env.BLOB_READ_WRITE_TOKEN;
  });

  afterAll(() => {
    if (saved === undefined) {
      delete process.env.BLOB_READ_WRITE_TOKEN;
    } else {
      process.env.BLOB_READ_WRITE_TOKEN = saved;
    }
  });

  it("returns false when BLOB_READ_WRITE_TOKEN is unset", () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(blobConfigured()).toBe(false);
  });

  it("returns true when BLOB_READ_WRITE_TOKEN is set", () => {
    process.env.BLOB_READ_WRITE_TOKEN = "dummy-token-for-config-test";
    expect(blobConfigured()).toBe(true);
  });

  it("reads the env var lazily on every call, never at module scope", () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(blobConfigured()).toBe(false);
    process.env.BLOB_READ_WRITE_TOKEN = "dummy-token-for-config-test";
    expect(blobConfigured()).toBe(true);
  });
});

describe.skipIf(!blobConfigured())(
  "leaderboard-blob real store round trip",
  () => {
    // Scratch namespace only, never the void-chaser/leaderboard-v1-* production path.
    const scratch = `void-chaser/leaderboard-test/${randomUUID()}.json`;
    const missing = `void-chaser/leaderboard-test/${randomUUID()}.json`;
    // Set by the create test, consumed by the CAS success test.
    let createEtag = "";

    afterAll(async () => {
      // Best effort cleanup; hooks do not run when the suite is skipped.
      try {
        await del(scratch);
      } catch {
        // Ignore: the scratch blob may already be gone.
      }
    });

    it("returns null for a missing blob", async () => {
      expect(await blobReadRaw(missing)).toBeNull();
    });

    it("creates a missing blob and reads it back with a non-empty etag", async () => {
      expect(await blobWriteCas(scratch, null, '["a"]')).toBe(true);
      const read = await blobReadRaw(scratch);
      expect(read).not.toBeNull();
      if (read === null) {
        return;
      }
      expect(read.raw).toBe('["a"]');
      expect(read.etag.length).toBeGreaterThan(0);
      createEtag = read.etag;
    });

    it("commits a CAS write when the etag still matches", async () => {
      expect(createEtag).not.toBe("");
      expect(await blobWriteCas(scratch, createEtag, '["b"]')).toBe(true);
      const read = await blobReadRaw(scratch);
      expect(read?.raw).toBe('["b"]');
    });

    it("rejects a CAS write with a stale etag and leaves storage unchanged", async () => {
      expect(await blobWriteCas(scratch, "stale-etag", '["c"]')).toBe(false);
      const read = await blobReadRaw(scratch);
      expect(read?.raw).toBe('["b"]');
    });
  },
);
