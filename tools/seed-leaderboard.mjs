#!/usr/bin/env node
// One-shot seed tool: imports the Void Chaser top 10 into a Vercel Blob store.
// Dry-run by default; pass --write to perform the write and --force to overwrite.

import { BlobNotFoundError, get, head, put } from "@vercel/blob";
import { readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_SOURCE = "data/leaderboard.json";
const DEFAULT_ENV = "production";
const BLOB_KEY_PREFIX = "void-chaser/leaderboard-v1";
const MAX_ENTRIES = 10;
const MIN_NAME_LENGTH = 1;
const MAX_NAME_LENGTH = 12;
const MIN_SCORE = 0;
const MAX_SCORE = 1000000;
const USAGE =
  "usage: node tools/seed-leaderboard.mjs [--source <path>] [--env <name>] [--write] [--force]";

/**
 * Expected failure carrying the process exit code for the run.
 */
class SeedError extends Error {
  /**
   * @param {string} message text printed to stderr
   * @param {number} code process exit code for the run
   */
  constructor(message, code) {
    super(message);
    this.name = "SeedError";
    this.code = code;
  }
}

/**
 * Parses CLI flags from argv. Returns null when an unknown flag or a missing
 * flag value is encountered.
 * @param {string[]} argv
 * @returns {{source: string, env: string, write: boolean, force: boolean} | null}
 */
function parseArgs(argv) {
  const options = {
    source: DEFAULT_SOURCE,
    env: DEFAULT_ENV,
    write: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write") {
      options.write = true;
      continue;
    }
    if (arg === "--force") {
      options.force = true;
      continue;
    }
    if (arg === "--source" || arg === "--env") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        return null;
      }
      if (arg === "--source") {
        options.source = value;
      } else {
        options.env = value;
      }
      i += 1;
      continue;
    }
    return null;
  }
  return options;
}

/**
 * Loads .env.local from the working directory when present so local runs pick
 * up BLOB_READ_WRITE_TOKEN. Absent or unparsable files are ignored.
 */
function loadLocalEnv() {
  try {
    process.loadEnvFile(path.join(process.cwd(), ".env.local"));
  } catch {
    // no local env file, fall back to the process environment
  }
}

/**
 * Reads the source JSON file, which must contain an array of rows.
 * @param {string} sourcePath
 * @returns {Promise<unknown[]>}
 */
async function readSourceRows(sourcePath) {
  let raw;
  try {
    raw = await readFile(sourcePath, "utf8");
  } catch {
    throw new SeedError(
      `ERROR: source file missing or unreadable: ${sourcePath} (pass --source <path> to select another file)`,
      1
    );
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SeedError(`ERROR: source file is not valid JSON: ${sourcePath}`, 1);
  }
  if (!Array.isArray(parsed)) {
    throw new SeedError(
      `ERROR: source file must contain a JSON array of rows: ${sourcePath}`,
      1
    );
  }
  return parsed;
}

/**
 * Describes the first violation in a row, or null when the row is valid.
 * @param {unknown} row
 * @returns {string | null}
 */
function rowViolation(row) {
  if (row === null || typeof row !== "object" || Array.isArray(row)) {
    return "row must be a JSON object";
  }
  if (typeof row.name !== "string") {
    return "name must be a string";
  }
  const nameLength = row.name.trim().length;
  if (nameLength < MIN_NAME_LENGTH || nameLength > MAX_NAME_LENGTH) {
    return `name must be ${MIN_NAME_LENGTH} to ${MAX_NAME_LENGTH} characters after trimming, got ${nameLength}`;
  }
  if (typeof row.score !== "number" || !Number.isFinite(row.score)) {
    return "score must be a finite number";
  }
  if (row.score < MIN_SCORE || row.score > MAX_SCORE) {
    return `score must be within ${MIN_SCORE} to ${MAX_SCORE}, got ${row.score}`;
  }
  if (typeof row.date !== "string" || row.date.length === 0) {
    return "date must be a non-empty string";
  }
  if (row.shipId !== undefined && typeof row.shipId !== "string") {
    return "shipId must be a string when present";
  }
  if (row.galaxy !== undefined && typeof row.galaxy !== "string") {
    return "galaxy must be a string when present";
  }
  return null;
}

/**
 * Validates every source row and fails the run on the first violation.
 * @param {unknown[]} rows
 */
function validateRows(rows) {
  rows.forEach((row, index) => {
    const violation = rowViolation(row);
    if (violation !== null) {
      throw new SeedError(`ERROR: row ${index}: ${violation}`, 1);
    }
  });
}

/**
 * Builds the seeded entries: scores floored, sorted highest first, capped at
 * the top 10.
 * @param {Array<Record<string, unknown>>} rows
 * @returns {Array<Record<string, unknown> & {score: number}>}
 */
function buildEntries(rows) {
  return rows
    .map((row) => ({ ...row, score: Math.floor(row.score) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ENTRIES);
}

/**
 * Target blob pathname for an environment segment.
 * @param {string} env
 * @returns {string}
 */
function pathnameFor(env) {
  return `${BLOB_KEY_PREFIX}-${env}.json`;
}

/**
 * Prints the dry-run report: source path, row count after slicing, top score,
 * top name and target pathname.
 * @param {string} sourcePath
 * @param {string} env
 * @param {Array<{name: string, score: number}>} entries
 */
function printReport(sourcePath, env, entries) {
  const top = entries[0];
  console.log(`source: ${sourcePath}`);
  console.log(`rows: ${entries.length}`);
  console.log(`top score: ${top ? top.score : "(none)"}`);
  console.log(`top name: ${top ? top.name : "(none)"}`);
  console.log(`target: ${pathnameFor(env)}`);
}

/**
 * Seeds the top 10 leaderboard rows into the target blob. The run stops after
 * the report unless --write is passed, and it refuses to overwrite non-empty
 * blob content unless --force is passed too.
 */
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options === null) {
    throw new SeedError(USAGE, 2);
  }

  loadLocalEnv();

  const rows = await readSourceRows(options.source);
  validateRows(rows);
  const entries = buildEntries(rows);
  printReport(options.source, options.env, entries);

  if (!options.write) {
    console.log("dry run: nothing written, pass --write to write");
    return;
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new SeedError(
      "ERROR: BLOB_READ_WRITE_TOKEN is not set, set BLOB_READ_WRITE_TOKEN (vercel env pull)",
      1
    );
  }

  const pathname = pathnameFor(options.env);
  let existing = null;
  try {
    existing = await head(pathname, { access: "private" });
  } catch (err) {
    if (!(err instanceof BlobNotFoundError)) {
      throw new SeedError(
        "ERROR: could not read target blob metadata, aborting before write",
        1
      );
    }
  }
  if (existing !== null && existing.size > 0 && !options.force) {
    throw new SeedError(
      `ERROR: target blob ${pathname} already has ${existing.size} bytes, pass --force to overwrite`,
      1
    );
  }

  const payload = JSON.stringify(entries, null, 2);
  await put(pathname, payload, { access: "private", allowOverwrite: true });
  console.log(`wrote ${entries.length} rows to ${pathname}`);

  const result = await get(pathname, { access: "private", useCache: false });
  if (result === null || result.stream === null) {
    throw new SeedError("ERROR: written blob could not be read back", 1);
  }
  const confirmedText = await new Response(result.stream).text();
  const confirmedRows = JSON.parse(confirmedText);
  if (!Array.isArray(confirmedRows)) {
    throw new SeedError("ERROR: written blob does not contain a JSON array", 1);
  }
  console.log(`confirmed: ${confirmedRows.length} rows read back from ${pathname}`);
}

try {
  await main();
} catch (err) {
  if (err instanceof SeedError) {
    console.error(err.message);
    process.exitCode = err.code;
  } else {
    console.error("ERROR: unexpected failure while seeding the leaderboard");
    process.exitCode = 1;
  }
}
process.exit(process.exitCode ?? 0);
