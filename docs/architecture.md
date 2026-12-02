# Architecture

Last updated: 2026-12-01

## Current state

Endless auto-forward runner (Subway Surfers in space) built on the solar-system asset base. This file is a per-phase snapshot.

## Component map

- src/game/runner.ts: pure kinematics (stepRunner, crash, restart, collectCoin, collectShield, applySlowmo, collectRepair, applyHit, absorbHit) plus the mainRunner lazy singleton.
- src/game/stream.ts: seeded pooled obstacle and pickup stream (mulberry32) with fairness invariants: passability, spacing, deterministic replay.
- src/game/collision.ts: two-sphere swept collision over the frame motion, consuming only the activeCount prefix.
- src/game/score.ts: scoreFor (floor(distance) + 10 * coins) and monotonic finite-guarded localStorage best.
- src/game/types.ts: sole shared-shape authority for the whole codebase.
- src/game/pause.ts: pause store shared by the rig (freezes the sim) and the shell (renders the menu).
- src/game/leaderboard.ts: device-local arcade top 10 with a session-memory fallback when storage is missing or corrupt.
- src/scene/EndlessRig.tsx: keyboard input, start gate, crash/collect dispatch, camera, FOV ramp and trauma shake.
- src/scene/ObstacleStream.tsx: seven-kind instanced renderer (asteroid, satellite, debris hostiles; coin, shield, slowmo, repair pickups) plus three inverted-hull outline meshes over pooled records.
- src/scene/DustStreaks.tsx: camera-local speed dust, single LineSegments draw, zero per-frame allocation.
- src/scene/PlanetParade.tsx: decorative planet flybys round-robinned from the body catalog, never collide.
- src/scene/SolarSystemCanvas.tsx: single R3F canvas shell, lights, vignette, runner wiring.
- src/components/HUD.tsx: instrument strip, title screen and game over card, 10 Hz throttled snapshot.
- src/components/VoidChaserApp.tsx: app shell plus Console toggle.
- src/lib/texture-manager.ts: shared photo texture singleton over the reviewed TextureManager.
- tools/mcp-smoke.mjs: 12-check MCP regression over a production build.

## Data flow

Keyboard to EndlessRig intent to stepRunner to stream advance to swept collision sweep to dispatch (crash or collect) to HUD at 10 Hz. Score recomputes inside the step from distance and coins; best score saves only on the crashed transition.

## What survived the pivot

- Rust/WASM RK4: retained as the honesty anchor, verify_kernel green, off the hot path of the run loop.
- Log-warp scale and floating origin: retained for SceneGraph planets; run distance converts corridor units with the declared UNITS_PER_KM from src/game/runner.ts.
- MCP bridge: 8 tools on protocol 2025-06-18, honesty extended with 5 endless declarations, declarations never removed.
- Two-lane rule: catalog data stays authoritative through get_system_catalog; in-scene satellite and debris fields are unlinked from the endless render loop.
- Photo textures: shared singleton, bundled CC BY 4.0 set with automatic credits.

## Testing gates

- `npx tsc --noEmit` must pass before a phase closes.
- `npx vitest run`: 40 tests across 4 suites (runner, stream, collision, score).
- `npm run build`: production build must succeed.
- `npm run smoke`: 12 MCP checks (server reachable, tool list, 5 new declarations, 3 retained declarations, verify_kernel).

## Hardening notes

- HB-004: this file is rewritten as a snapshot at each phase boundary, docs/decisions.md is append only.
- HB-008: shared shapes live only in src/game/types.ts.
- HB-016: activeCount prefix rule, every consumer reads live stream records only through [0, activeCount).
- HB-017: legacy handler sweep, old free-flight keyboard handlers and store mutation paths removed from the shell.
- HB-018: disk-verified claims, implementer claims are grep-verified against files on disk before review.
- HB-003: type check must pass before a phase closes.

## Brand

Game branded Void Chaser (formerly Starfarer); GitHub repo void-chaser. Internal legacy keys (starfarer:bestScore, starfarer:discoveries) intentionally unchanged to preserve saved data.
