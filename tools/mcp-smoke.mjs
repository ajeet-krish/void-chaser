#!/usr/bin/env node
// Deterministic MCP regression smoke check for the honesty panel.
// Requires a production build: run `npm run build` before invoking.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const MCP_ENDPOINT = `${BASE}/api/mcp`;
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POLL_INTERVAL_MS = 250;
const POLL_TIMEOUT_MS = 20000;
const FETCH_TIMEOUT_MS = 2000;
const PORT_PROBE_TIMEOUT_MS = 1500;
const TEARDOWN_PORT_WAIT_MS = 1000;
const SIGKILL_DELAY_MS = 5000;
const FINAL_KILL_WAIT_MS = 2000;
const OUTPUT_TAIL_CHARS = 1200;
const MIN_TOOL_COUNT = 8;

const REQUIRED_TOOL_NAMES = [
  "get_manifest",
  "get_limits",
  "get_demo_config",
  "verify_kernel",
  "get_system_catalog",
  "get_director",
  "get_honesty",
  "get_texture_credits",
];

const NEW_DECLARATIONS = [
  "arcade kinematic forward flight",
  "seeded procedural generation with mulberry32",
  "decorative parade round-robinned",
  "UNITS_PER_KM",
  "unlinked from the endless mode render loop",
];

const PRE_EXISTING_DECLARATIONS = [
  "mission planning",
  "logarithmic distance compression",
  "point mass bodies",
];

const pendingTimers = new Set();
const checkResults = [];
let rpcId = 0;

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingTimers.delete(timer);
      resolve();
    }, ms);
    pendingTimers.add(timer);
  });
}

function clearPendingTimers() {
  for (const timer of pendingTimers) {
    clearTimeout(timer);
  }
  pendingTimers.clear();
}

function reportCheck(label, passed, observed) {
  checkResults.push(Boolean(passed));
  const status = passed ? "PASS" : "FAIL";
  console.log(`[${status}] ${label} (observed: ${observed})`);
}

function rpcErrorText(body) {
  if (body && body.error) {
    return `rpc error ${body.error.code}: ${body.error.message}`;
  }
  return null;
}

function extractText(body) {
  const content = body && body.result ? body.result.content : undefined;
  if (Array.isArray(content)) {
    return content
      .map((item) => (item && typeof item.text === "string" ? item.text : ""))
      .join("\n");
  }
  return JSON.stringify((body && body.result) || "");
}

async function rpc(method, params) {
  rpcId += 1;
  const response = await fetch(MCP_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  return response.json();
}

async function portResponds() {
  try {
    await fetch(BASE, { signal: AbortSignal.timeout(PORT_PROBE_TIMEOUT_MS) });
    return true;
  } catch {
    return false;
  }
}

async function waitForServer(server) {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      return null;
    }
    try {
      const response = await fetch(BASE, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      return response;
    } catch {
      await sleep(POLL_INTERVAL_MS);
    }
  }
  return null;
}

async function stopServer(server) {
  if (server.exitCode !== null || server.signalCode !== null) {
    return;
  }
  let markExited = () => {};
  const exited = new Promise((resolve) => {
    markExited = () => resolve(true);
  });
  server.once("exit", () => markExited());
  server.kill("SIGTERM");
  const stoppedGracefully = await Promise.race([exited, sleep(SIGKILL_DELAY_MS).then(() => false)]);
  if (stoppedGracefully) {
    return;
  }
  if (server.exitCode === null && server.signalCode === null) {
    server.kill("SIGKILL");
    await Promise.race([exited, sleep(FINAL_KILL_WAIT_MS).then(() => false)]);
  }
}

async function runChecks() {
  const listBody = await rpc("tools/list", {});
  const listErrorText = rpcErrorText(listBody);
  const tools = listBody && listBody.result && Array.isArray(listBody.result.tools)
    ? listBody.result.tools
    : [];

  reportCheck(
    `tools/list returns at least ${MIN_TOOL_COUNT} tools`,
    listErrorText === null && tools.length >= MIN_TOOL_COUNT,
    listErrorText === null ? String(tools.length) : listErrorText
  );

  const toolNames = tools.map((tool) => (tool && typeof tool.name === "string" ? tool.name : ""));
  const missingToolNames = REQUIRED_TOOL_NAMES.filter((name) => !toolNames.includes(name));
  const namesObserved = listErrorText !== null
    ? listErrorText
    : missingToolNames.length === 0
      ? toolNames.join(", ")
      : `missing: ${missingToolNames.join(", ")}`;
  reportCheck(
    "tools/list includes all required tool names",
    listErrorText === null && missingToolNames.length === 0,
    namesObserved
  );

  const honestyBody = await rpc("tools/call", { name: "get_honesty", arguments: {} });
  const honestyErrorText = rpcErrorText(honestyBody);
  const honestyRaw = JSON.stringify(honestyBody);

  for (const declaration of NEW_DECLARATIONS) {
    const found = honestyErrorText === null && honestyRaw.includes(declaration);
    reportCheck(
      `get_honesty declares "${declaration}"`,
      found,
      honestyErrorText === null ? (found ? "found" : "missing") : honestyErrorText
    );
  }

  for (const declaration of PRE_EXISTING_DECLARATIONS) {
    const found = honestyErrorText === null && honestyRaw.includes(declaration);
    reportCheck(
      `get_honesty retains "${declaration}"`,
      found,
      honestyErrorText === null ? (found ? "found" : "missing") : honestyErrorText
    );
  }

  const kernelBody = await rpc("tools/call", { name: "verify_kernel", arguments: {} });
  const kernelErrorText = rpcErrorText(kernelBody);
  const kernelHasResult = Boolean(kernelBody && kernelBody.result !== undefined && kernelBody.result !== null);
  const allPassedMatch = extractText(kernelBody).match(/"allPassed":\s*(true|false)/);
  const kernelObserved = kernelErrorText !== null
    ? kernelErrorText
    : kernelHasResult
      ? `result present${allPassedMatch ? `, allPassed=${allPassedMatch[1]}` : ""}`
      : "no result in response";
  reportCheck(
    "verify_kernel returns a result without error",
    kernelErrorText === null && kernelHasResult,
    kernelObserved
  );
}

async function main() {
  if (!existsSync(path.join(REPO_ROOT, ".next"))) {
    console.error("ERROR: .next build output not found. run npm run build first.");
    process.exitCode = 1;
    return;
  }

  if (await portResponds()) {
    console.log("SMOKE FAIL: port 3199 already in use (stale server?)");
    process.exitCode = 1;
    return;
  }

  const nextBinPath = path.join(REPO_ROOT, "node_modules", "next", "dist", "bin", "next");
  if (!existsSync(nextBinPath)) {
    console.error(`ERROR: next binary not found at ${nextBinPath}. run npm install first.`);
    process.exitCode = 1;
    return;
  }

  const server = spawn(process.execPath, [nextBinPath, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: REPO_ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdoutTail = "";
  let stderrTail = "";
  let spawnFailure = "";
  let portStillServing = false;
  server.stdout.setEncoding("utf8");
  server.stderr.setEncoding("utf8");
  server.stdout.on("data", (chunk) => {
    stdoutTail = (stdoutTail + chunk).slice(-OUTPUT_TAIL_CHARS);
  });
  server.stderr.on("data", (chunk) => {
    stderrTail = (stderrTail + chunk).slice(-OUTPUT_TAIL_CHARS);
  });
  server.on("error", (err) => {
    spawnFailure = err.message;
  });

  try {
    const readyResponse = await waitForServer(server);
    if (!readyResponse) {
      const tail = stderrTail.trim() || stdoutTail.trim() || spawnFailure || "(no server output captured)";
      console.error(`ERROR: server did not become reachable at ${BASE} within ${POLL_TIMEOUT_MS} ms.`);
      console.error(`SERVER OUTPUT TAIL:\n${tail}`);
      console.log("SMOKE FAIL");
      process.exitCode = 1;
      return;
    }
    reportCheck("server reachable", true, `HTTP ${readyResponse.status} from ${BASE}`);
    await runChecks();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    reportCheck("script completed without runtime error", false, message);
  } finally {
    await stopServer(server);
    clearPendingTimers();
    await sleep(TEARDOWN_PORT_WAIT_MS);
    clearPendingTimers();
    if (await portResponds()) {
      console.log("SMOKE FAIL: port 3199 still serving after teardown (orphaned server)");
      portStillServing = true;
    }
  }

  const total = checkResults.length;
  const passedCount = checkResults.filter(Boolean).length;
  if (passedCount === total && !portStillServing) {
    console.log(`SMOKE PASS (${passedCount}/${total})`);
    process.exitCode = 0;
  } else {
    console.log(`SMOKE FAIL (${passedCount}/${total})`);
    process.exitCode = 1;
  }
  if (portStillServing) {
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`ERROR: ${message}`);
  console.log("SMOKE FAIL");
  process.exitCode = 1;
}
process.exit(process.exitCode ?? 0);
