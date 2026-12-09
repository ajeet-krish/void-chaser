# Architecture

Last updated: 2026-12-09 (Phase 11.2/11.3)

## Current state

Void Chaser: zero-install 3D endless arcade space dash (Subway Surfers in space) with 8 galaxies to 20,000 km, 7 selectable ships with unique traits, procedural Web Audio SFX, a live holographic Flight Director with bounties and tactical debriefs, and a Global Top 10 arcade leaderboard persisted to Vercel Blob with a local file fallback. All legacy orbital mechanics and Rust/WASM files have been removed. This file is a per-phase snapshot.

## Component map

- `src/game/runner.ts`: pure kinematics (`stepRunner`, `crash`, `restart`, `collectCoin`, `collectShield`, `applySlowmo`, `collectRepair`, `applyHit`, `absorbHit`, `registerNearMiss`) plus the `mainRunner` lazy singleton.
- `src/game/stream.ts`: seeded pooled obstacle and pickup stream (`mulberry32`) with fairness invariants: passability, spacing, deterministic replay.
- `src/game/collision.ts`: two-sphere swept collision over the frame motion, consuming only the `activeCount` prefix.
- `src/game/score.ts`: `scoreFor` (`floor(distance) + 10 * coins + bonusScore`) and monotonic finite-guarded `localStorage` best.
- `src/game/ship-select.ts`: 7 selectable vessels (`SHIP_FLEET`) with signature gameplay traits and `localStorage` persistence.
- `src/game/bounties.ts`: 3 live-tracked Flight Director bounties per run.
- `src/game/debrief.ts`: post-run S/A/B/C tactical debrief generator.
- `src/game/audio.ts` & `src/game/sfx.ts`: soundtrack player with mute/volume persistence and procedural Web Audio SFX synthesizer (gameplay + tactile UI SFX).
- `src/game/feedback.ts`: hitstop, glitch/impact pulse, and cursor mode store.
- `src/game/leaderboard.ts` & `src/lib/leaderboard-store.ts`: Global Top 10 leaderboard client (fetch and submit against `/api/leaderboard` with `localStorage` plus session-memory fallback when offline) and server persistence (`applySubmission`, `normalizeEntries`, `submitLeaderboardEntry`) over the Blob or file backend.
- `src/lib/leaderboard-blob.ts`: Vercel Blob transport (`blobConfigured`, `blobReadRaw`, `blobWriteCas`), true ETag compare-and-set writes via `put` `ifMatch`, one JSON blob per environment at `void-chaser/leaderboard-v1-{env}.json`.
- `app/api/leaderboard/route.ts`: validated GET/POST leaderboard route; `LeaderboardUnavailableError` maps to HTTP 503 with a generic message.
- `tools/seed-leaderboard.mjs`: Phase 11.3 seed tool that imports an existing top 10 JSON file into the production blob once.
- `src/game/system.ts`: decorative `BODIES` catalog for `PlanetParade` and `TEXTURE_MANIFEST` (CC BY 4.0 credits).
- `src/game/types.ts`: sole shared-shape authority for the whole codebase.
- `src/game/pause.ts`: pause store shared by the rig (freezes the sim) and the shell (renders the pause/settings modal).
- `src/scene/EndlessRig.tsx`: keyboard input, start gate, crash/collect/near-miss dispatch, camera, FOV ramp, and trauma shake.
- `src/scene/ObstacleStream.tsx`: seven-kind instanced renderer (asteroid, satellite, debris hostiles; coin, shield, slowmo, repair pickups) plus three inverted-hull outline meshes over pooled records.
- `src/scene/DustStreaks.tsx`: camera-local speed dust, single `LineSegments` draw, zero per-frame allocation.
- `src/scene/PlanetParade.tsx` & `src/scene/AstronautParade.tsx`: decorative planet and astronaut flybys, never collide.
- `src/scene/SpaceBackdrop.tsx`: 8-galaxy 4096px skyboxes with Hubble photo skies and warp transitions.
- `src/scene/Ship.tsx`: GLB vessel renderer with drag-to-inspect on title screen and i-frame outline flash.
- `src/scene/SolarSystemCanvas.tsx`: single R3F canvas shell, lights, post-processing bloom/tone mapping/vignette.
- `src/components/HUD.tsx`: instrument strip, title screen (Top 5 preview + ship picker), and game over card.
- `src/components/FlightDirector.tsx`: bottom-left live bounties visor + expandable holographic Debrief/Bounties/Comms overlay.
- `src/components/LeaderboardModal.tsx`: dedicated top-right Global Top 10 leaderboard modal.
- `src/components/InfoModal.tsx`: project brief, features, simulation boundaries, and texture credits modal.
- `src/components/VoidChaserApp.tsx`: app shell, top-right quickbar, and unified holographic Rules and Pause/Settings modals.
- `src/components/GlitchOverlay.tsx`: Bayer-dithered impact frame, RGB glitch tear, and critical hull edge vignette.
- `src/components/TacticalCursor.tsx`: adaptive crosshair reticle with interactive target-lock and ship orbit morphing.
- `src/lib/texture-manager.ts`: shared photo texture singleton over `TextureManager`.
- `app/api/mcp/route.ts` & `tools/mcp-smoke.mjs`: 6-tool MCP endpoint (`get_manifest`, `get_system_catalog`, `get_director`, `get_honesty`, `get_texture_credits`, `get_leaderboard`; the leaderboard payload degrades to `source: "unavailable"` on a storage outage) and production smoke check.

## Data flow

Keyboard to `EndlessRig` intent to `stepRunner` to stream advance to swept collision sweep to dispatch (crash, collect, or near-miss) to `HUD` at 10 Hz and `FlightDirector` bounties/debrief. Score recomputes inside the step from distance, crystals, and bonus points; best score saves on the crashed transition.

Leaderboard: a qualifying run posts to `/api/leaderboard`; `submitLeaderboardEntry` reads the current board (Blob or file), computes rank with the pure `applySubmission`, and commits with an ETag compare-and-set write (Blob mode) or an atomic file write (fallback mode). Responses feed the Top 5 title preview and the LeaderboardModal; the client keeps a `localStorage` fallback board when the network or storage is unavailable.

## Leaderboard storage (Vercel Blob, shipped Phase 11.2)

- One JSON blob per deployment environment at `void-chaser/leaderboard-v1-{VERCEL_ENV|local}.json`, so previews never touch the judged board.
- `src/lib/leaderboard-blob.ts` is transport only: `blobConfigured`, `blobReadRaw` (`get` with `useCache: false`, returns raw text plus the ETag, null on a missing blob), `blobWriteCas` (`put` with `ifMatch` against the read ETag, `BlobPreconditionFailedError` reads as a conflict).
- The installed `@vercel/blob` 2.9.0 exposes conditional writes (confirmed at install time), so writes are true compare-and-set rather than the earlier approved write-then-verify fallback.
- The submit loop is read, `applySubmission`, CAS write, up to 3 attempts; a conflict re-reads and recomputes, and exhaustion returns `saved: false` honestly with the latest board.
- `BLOB_READ_WRITE_TOKEN` presence is the only switch: when set, Blob is the only backend (errors never fall back to files, no split-brain); when absent, the JSON file fallback (`data/leaderboard.json` with an `os.tmpdir()` fallback) serves the same shape.
- Storage outages surface as `LeaderboardUnavailableError`; `app/api/leaderboard/route.ts` maps it to HTTP 503 with a generic message, and the MCP `get_leaderboard` payload degrades to `source: "unavailable"`.
- Residual risk: the create path (first-ever write) carries no precondition, so a concurrent first-write pair can lose one entry. Every later write is atomic. (D-008)

## Testing gates

- `npx tsc --noEmit` must pass before a phase closes.
- `npx vitest run`: unit tests across `src/game/*.test.ts` and `src/lib/*.test.ts`.
- `npm run build`: production build must succeed.
- `npm run smoke`: MCP regression checks over a production build (`get_manifest`, `get_honesty`, `get_leaderboard`, 6-tool list).

## Hardening notes

- HB-004: this file is rewritten as a snapshot at each phase boundary; `docs/decisions.md` is append-only.
- HB-008: shared shapes live only in `src/game/types.ts`.
- HB-016: `activeCount` prefix rule; every consumer reads live stream records only through `[0, activeCount)`.
- HB-003: type check must pass before a phase closes.
- HB-042/043/044: deferred review Lows from the leaderboard wave (server-side error logging, `writeGlobalLeaderboard` configured-backend guard, skip-guarded real-store tests), recorded in D-008.

## Brand

Game branded Void Chaser (formerly Starfarer); GitHub repo `void-chaser`. Internal legacy keys (`starfarer:bestScore`, `void-chaser:leaderboard`, `voidchaser:ship`) intentionally unchanged to preserve saved data.
