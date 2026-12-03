import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_CFG, PRESETS } from "../../../src/lib/presets";
import { runAnalyticChecks } from "../../../src/lib/verify-ts";
import { BODIES, DEBRIS_FIELDS, TEXTURE_MANIFEST, TLE_SOURCES } from "../../../src/game/system";
import { BAKED_ANSWERS, DIRECTOR_META, MISSION_CARD } from "../../../src/game/director-data";
import { BOUNTY_POOL } from "../../../src/game/bounties";
import { readGlobalLeaderboard } from "../../../src/lib/leaderboard-store";

export const runtime = "nodejs";

const CORS_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, mcp-session-id",
  "Mcp-Session-Id": "void-chaser-static",
};

const SERVER_INFO = { name: "void-chaser", version: "0.2.0" };
const PROTOCOL_VERSION = "2025-06-18";

const HONESTY_TEXT = [
  "2D model shown in 3D",
  "point-mass Earth",
  "prescribed Moon on a fixed circular path",
  "log-compressed transfer zone beyond Earth orbit",
  "Mars is a direction marker only, not a modeled destination",
  "single continuous burn, no multi-burn mission plan",
  "highly elliptical orbit after launch",
];

const HONESTY_LINES = [
  "This is a 2D model shown in 3D.",
  "Earth is a point mass; there is no oblateness, no third-body Earth-Moon coupling, and no perturbations.",
  "The Moon follows a prescribed circular path and is not integrated as a body.",
  "Distances beyond Earth orbit are log-compressed in the scene.",
  "Mars is a direction marker only and is not a modeled destination.",
  "The rocket performs a single continuous burn.",
  "The orbit after launch is highly elliptical.",
  "Not for mission planning.",
];

interface ToolSpec {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required: string[] };
}

function emptySchema(): { type: "object"; properties: Record<string, unknown>; required: string[] } {
  return { type: "object", properties: {}, required: [] };
}

const TOOLS: ToolSpec[] = [
  {
    name: "get_manifest",
    description:
      "Return the artifact manifest: name, live purpose, file inventory groups, kernel info, and demo config.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_limits",
    description:
      "Return the structured model limits derived from the presets plus static honesty text about what the simulation does not model.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_demo_config",
    description: "Return the PRESETS and DEFAULT_CFG mission configurations used by the live demo.",
    inputSchema: emptySchema(),
  },
  {
    name: "verify_kernel",
    description:
      "Run deterministic analytic checks (circular orbit, escape velocity, energy conservation) in TypeScript mirroring the Rust kernel tests, and return the results with an allPassed flag.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_system_catalog",
    description:
      "Return the Void Chaser solar system body catalog, debris fields, texture credits and pinned TLE sources.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_director",
    description:
      "Return Flight Director provenance, live bounty definitions, and the grounded answer corpus from Santai agent 466.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_honesty",
    description: "Return the declared real and staged boundaries of the Void Chaser game.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_texture_credits",
    description: "Return the texture manifest with attribution required by CC BY 4.0.",
    inputSchema: emptySchema(),
  },
  {
    name: "get_leaderboard",
    description: "Return the current Global Top 10 arcade leaderboard entries.",
    inputSchema: emptySchema(),
  },
];

function buildManifest(): unknown {
  return {
    name: "void-chaser",
    purpose:
      "A zero-install 3D endless arcade space dash with deterministic obstacle streams, signature ship traits, procedural Web Audio SFX, a live Flight Director with bounties and tactical debriefs, and a Global Top 10 leaderboard.",
    inventory: [
      {
        group: "app shell",
        path: "app",
        files: ["globals.css", "layout.tsx", "page.tsx", "api/mcp/route.ts", "api/leaderboard/route.ts"],
      },
      {
        group: "UI components",
        path: "src/components",
        files: ["VoidChaserApp.tsx", "HUD.tsx", "FlightDirector.tsx", "InfoModal.tsx"],
      },
      {
        group: "3D scene",
        path: "src/scene",
        files: [
          "SolarSystemCanvas.tsx", "EndlessRig.tsx", "ObstacleStream.tsx", "CorridorEdges.tsx",
          "DustStreaks.tsx", "SpaceBackdrop.tsx", "PlanetParade.tsx", "Ship.tsx",
          "AstronautParade.tsx",
        ],
      },
      {
        group: "game logic",
        path: "src/game",
        files: [
          "runner.ts", "stream.ts", "collision.ts", "stages.ts", "run-stats.ts",
          "leaderboard.ts", "pause.ts", "score.ts", "store.ts", "system.ts",
          "director-data.ts", "types.ts", "ship-select.ts", "audio.ts",
          "sfx.ts", "bounties.ts", "debrief.ts",
        ],
      },
      {
        group: "shared lib",
        path: "src/lib",
        files: [
          "presets.ts", "verify-ts.ts", "model-geometries.ts", "texture-manager.ts",
          "textures.ts", "asset-loader.ts", "types.ts",
        ],
      },
      {
        group: "Rust kernel source",
        path: "wasm-src",
        files: [
          "Cargo.toml",
          "src/lib.rs",
          "src/physics/constants.rs",
          "src/physics/forces.rs",
          "src/physics/integrator.rs",
          "src/physics/mission.rs",
          "src/physics/state.rs",
          "src/physics/verdict.rs",
          "src/tests/verification.rs",
        ],
      },
      {
        group: "tools",
        path: "tools",
        files: ["mcp-smoke.mjs", "export_glb.py", "export_glb.sh"],
      },
      {
        group: "public models",
        path: "public/models",
        files: [
          "asteroid-rock.glb", "satellite-dish.glb", "debris-panel.glb",
          "coin-crystal.glb", "planet-1.glb", "planet-2.glb",
          "planet-3.glb", "planet-4.glb", "planet-5.glb", "planet-6.glb",
          "planet-7.glb", "planet-8.glb", "planet-9.glb",
          "planet-10.glb", "planet-11.glb",
          "ship-frog.glb", "ship-redpanda.glb", "ship-flamingo.glb",
          "ship-bee.glb", "ship-liz.glb", "ship-liz-2.glb", "ship-xwing.glb",
          "astronaut-frog.glb", "astronaut-redpanda.glb",
          "astronaut-flamingo.glb", "astronaut-bee.glb",
        ],
      },
      {
        group: "public images",
        path: "public/images",
        files: [
          "stage-violet.jpg", "stage-emerald.jpg", "stage-ember.jpg",
          "stage-amber.jpg", "stage-ice.jpg", "stage-rose.jpg",
          "stage-silver.jpg", "stage-event.jpg",
        ],
      },
      {
        group: "public audio",
        path: "public/audio",
        files: ["monume-cyberpunk-603951.mp3"],
      },
    ],
    kernel: {
      language: "Rust",
      crate: "launch-lab",
      version: "0.1.0",
      build: "wasm-bindgen cdylib compiled to WebAssembly for the crate; the WASM/JS bundle is not embedded in the app, Rust source is retained in wasm-src/ for verification, verify_kernel executes the src/lib/verify-ts.ts analytic mirror",
      entrypoints: ["run_mission_wasm(cfg)", "verify()"],
      integrator: "classical fourth order Runge-Kutta with fixed step",
      forces: [
        "point-mass Earth gravity",
        "prescribed circular Moon",
        "exponential atmosphere drag",
        "textbook thrust with staging",
      ],
      serverSideMirror: "src/lib/verify-ts.ts re implements the analytic checks in TypeScript so this API can report real results without WASM",
    },
    demoConfig: {
      defaultCfg: DEFAULT_CFG,
      presets: PRESETS,
      cfgFields: ["dest", "thrustKn", "propKg", "angleDeg", "staging"],
    },
  };
}

function buildLimits(): unknown {
  const entries = Object.entries(PRESETS);
  const thrusts = entries.map(([, cfg]) => cfg[1]);
  const props = entries.map(([, cfg]) => cfg[2]);
  const angles = entries.map(([, cfg]) => cfg[3]);
  return {
    source: "src/lib/presets.ts",
    presetCount: entries.length,
    destinations: ["Reach orbit", "To the Moon", "Escape Earth", "Deep space"],
    presetRanges: {
      thrustKn: { min: Math.min(...thrusts), max: Math.max(...thrusts) },
      propKg: { min: Math.min(...props), max: Math.max(...props) },
      angleDeg: { min: Math.min(...angles), max: Math.max(...angles) },
    },
    defaultCfg: DEFAULT_CFG,
    honestyKeywords: HONESTY_TEXT,
    honesty: HONESTY_LINES,
  };
}

function buildDemoConfig(): unknown {
  return {
    presets: PRESETS,
    defaultCfg: DEFAULT_CFG,
    cfgFields: ["dest", "thrustKn", "propKg", "angleDeg", "staging"],
    destinations: ["Reach orbit", "To the Moon", "Escape Earth", "Deep space"],
  };
}

function buildVerifyKernel(): unknown {
  const results = runAnalyticChecks();
  return {
    results,
    allPassed: results.every((r) => r.passed),
    runtime: "typescript analytic mirror of wasm-src/src/tests/verification.rs",
  };
}

function buildSystemCatalog(): unknown {
  return {
    bodies: BODIES,
    debrisFields: DEBRIS_FIELDS,
    tleSources: TLE_SOURCES,
    note: "Orbital elements are J2000 mean values for display, not ephemeris grade.",
  };
}

function buildDirector(): unknown {
  return {
    meta: DIRECTOR_META,
    mission: MISSION_CARD,
    bounties: BOUNTY_POOL,
    answerCount: BAKED_ANSWERS.length,
    answers: BAKED_ANSWERS.map((a) => ({
      id: a.id,
      intent: a.intent,
      question: a.question,
      text: a.answers[0],
    })),
    note: "Answers are pre generated from Santai agent 466 and grounded in knowledge base 835, paired with live run-aware tactical debriefs and trackable bounties.",
  };
}

function buildHonesty(): unknown {
  return {
    real: [
      "Rust WASM RK4 kernel",
      "Earth mu 398600.4418 and radius 6371 km",
      "real CelesTrak TLE sets",
      "SGP4 satellite propagation",
    ],
    staged: [
      "logarithmic distance compression",
      "warp is time compression along a computed arc",
      "point mass bodies",
      "procedural debris clouds",
      "pre generated Flight Director answers",
      "The endless runner uses arcade kinematic forward flight; the Rust/WASM RK4 kernel is retained and verifiable through verify_kernel but is not integrated in the run loop.",
      "Obstacle, crystal and boost placement is seeded procedural generation with mulberry32, not a real population model.",
      "Planets passed during a run are a decorative parade round-robinned from the body catalog; they are not ephemerides and never collide with the ship.",
      "Run distance uses the declared arcade conversion UNITS_PER_KM from src/game/runner.ts; corridor coordinates are scene units, not physical kilometers.",
      "Catalog satellites and debris remain available through get_system_catalog; their in-scene instanced fields were unlinked from the endless mode render loop.",
    ],
    notFor: ["mission planning"],
  };
}

function buildTextureCredits(): unknown {
  return {
    manifest: TEXTURE_MANIFEST,
    license: "CC BY 4.0",
    attributionRequired: true,
  };
}

function textResponse(payload: unknown): { content: Array<{ type: "text"; text: string }> } {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
}

function rpcResult(id: unknown, result: unknown): NextResponse {
  return new NextResponse(JSON.stringify({ jsonrpc: "2.0", id, result }), {
    status: 200,
    headers: CORS_HEADERS,
  });
}

function rpcError(id: unknown, code: number, message: string): NextResponse {
  return new NextResponse(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }), {
    status: 200,
    headers: CORS_HEADERS,
  });
}

async function handleToolCall(id: unknown, params: Record<string, unknown>): Promise<NextResponse> {
  const name = typeof params.name === "string" ? params.name : "";
  let payload: unknown;
  switch (name) {
    case "get_manifest":
      payload = buildManifest();
      break;
    case "get_limits":
      payload = buildLimits();
      break;
    case "get_demo_config":
      payload = buildDemoConfig();
      break;
    case "verify_kernel":
      payload = buildVerifyKernel();
      break;
    case "get_system_catalog":
      payload = buildSystemCatalog();
      break;
    case "get_director":
      payload = buildDirector();
      break;
    case "get_honesty":
      payload = buildHonesty();
      break;
    case "get_texture_credits":
      payload = buildTextureCredits();
      break;
    case "get_leaderboard":
      payload = { entries: await readGlobalLeaderboard(), source: "global" };
      break;
    default:
      return rpcError(id, -32602, `Unknown tool: ${name || "(missing name)"}`);
  }
  return rpcResult(id, textResponse(payload));
}

export async function POST(req: NextRequest): Promise<Response> {
  let id: unknown = null;
  try {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await req.text());
    } catch {
      return rpcError(null, -32700, "Parse error: request body is not valid JSON");
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return rpcError(null, -32600, "Invalid Request: expected a JSON-RPC 2.0 object");
    }
    const rpc = parsed as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
    if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
      return rpcError(null, -32600, "Invalid Request: jsonrpc must be 2.0 and method must be a string");
    }
    if (!("id" in rpc)) {
      return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    }
    id = rpc.id ?? null;
    const params =
      typeof rpc.params === "object" && rpc.params !== null
        ? (rpc.params as Record<string, unknown>)
        : {};
    switch (rpc.method) {
      case "initialize":
        return rpcResult(id, {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        });
      case "ping":
        return rpcResult(id, {});
      case "tools/list":
        return rpcResult(id, { tools: TOOLS });
      case "tools/call":
        return await handleToolCall(id, params);
      default:
        return rpcError(id, -32601, `Unknown method: ${rpc.method}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error";
    return rpcError(id, -32603, `Internal error: ${message}`);
  }
}

export async function GET(): Promise<Response> {
  return new NextResponse(
    JSON.stringify({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32601, message: "Method not allowed: use POST for JSON-RPC 2.0 requests" },
    }),
    { status: 405, headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS" } }
  );
}

export async function OPTIONS(): Promise<Response> {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
