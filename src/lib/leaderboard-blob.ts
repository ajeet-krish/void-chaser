/**
 * Vercel Blob transport for the leaderboard. This layer is transport only:
 * raw strings in and out, plus the ETag needed for compare-and-set writes.
 * Parsing, ranking, and availability policy live in leaderboard-store.ts.
 *
 * The @vercel/blob SDK was checked at install time (2.9.0) and does expose
 * conditional writes via put ifMatch, so this transport performs true
 * compare-and-set instead of write-then-verify.
 */

import {
  BlobNotFoundError,
  BlobPreconditionFailedError,
  get,
  put,
  type GetBlobResult,
  type PutCommandOptions,
} from "@vercel/blob";
import { LeaderboardUnavailableError } from "./leaderboard-store";

export interface BlobRead {
  raw: string;
  etag: string;
}

/** True when BLOB_READ_WRITE_TOKEN is present. Read lazily, never at module scope. */
export function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/**
 * Read one blob as text with its ETag for compare-and-set writes.
 * Null when the blob does not exist (empty board, not an error).
 * Throws LeaderboardUnavailableError on network or permission failure.
 * Reads with useCache: false so read-after-write always sees the latest content.
 */
export async function blobReadRaw(pathname: string): Promise<BlobRead | null> {
  let result: GetBlobResult | null;
  try {
    result = await get(pathname, { access: "private", useCache: false });
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      return null;
    }
    throw new LeaderboardUnavailableError("Failed to read leaderboard blob", {
      cause: error,
    });
  }
  if (result === null) {
    return null;
  }
  if (result.statusCode !== 200) {
    throw new LeaderboardUnavailableError(
      "Unexpected not-modified response while reading leaderboard blob",
    );
  }
  try {
    const raw = await new Response(result.stream).text();
    return { raw, etag: result.blob.etag };
  } catch (error) {
    throw new LeaderboardUnavailableError(
      "Failed to read leaderboard blob content",
      { cause: error },
    );
  }
}

/**
 * Compare-and-set write: store raw only when the blob's current ETag still
 * equals expectedEtag. Pass null expectedEtag to create a missing blob
 * (create path: no precondition, narrow first-write race accepted and documented).
 * True when committed. False when the ETag no longer matches (conflict, caller
 * retries). Throws LeaderboardUnavailableError on any other failure.
 */
export async function blobWriteCas(
  pathname: string,
  expectedEtag: string | null,
  raw: string,
): Promise<boolean> {
  const options: PutCommandOptions = {
    access: "private",
    allowOverwrite: true,
    ...(expectedEtag !== null ? { ifMatch: expectedEtag } : {}),
  };
  try {
    await put(pathname, raw, options);
    return true;
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) {
      return false;
    }
    throw new LeaderboardUnavailableError("Failed to write leaderboard blob", {
      cause: error,
    });
  }
}
