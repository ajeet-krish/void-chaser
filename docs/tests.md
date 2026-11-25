# Starfarer Test Results

Last updated: 2026-11-25

## 2026-11-25 - Verification: tsc, build, MCP smoke

Source SHA: 79a4fc2341a33873b89771707449e555d6da8a0f

| Test | Verdict | Notes |
|------|---------|-------|
| `npx tsc --noEmit` | PASS | exit 0, no type errors |
| `npm run build` | PASS | Next.js 16.4.6, compiled, 4/4 static pages, `/api/mcp` dynamic |
| MCP smoke: tools/list on `/api/mcp` | PASS | 8 tools returned, all 4 new tools present |

Smoke test: `node mcp-smoke.mjs` POSTed `{jsonrpc:"2.0",id:1,method:"tools/list"}` to a temporary `npm run start -- -p 3123` server.

Output: `tools/list returned 8 tools: get_manifest, get_limits, get_demo_config, verify_kernel, get_system_catalog, get_director, get_honesty, get_texture_credits` then `SMOKE PASS: all 4 required tools present` (exit 0).

Coverage summary: type check, production build, and JSON-RPC tools/list endpoint with get_system_catalog, get_director, get_honesty, get_texture_credits. No failures. No source files modified.
