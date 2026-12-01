# Starfarer Reviews

Last updated: 2026-12-01 (Phase 5.2 round 3 verdict)

## Security Review (2026-11-25)

Scope: app/api/mcp/route.ts, texture and model loading, chat rendering, token handling, localStorage.

### 1. API route input validation and CORS
PASS. JSON-RPC body parsing is error handled (route.ts:343-347), validated as a non-array object (348-350), and checked for jsonrpc 2.0 plus string method (352-354). Missing id returns 202 (355-357), params are coerced only when an object (359-362), and unknown methods and tools return -32601 and -32602 errors (376-377, 334). Note: CORS uses Access-Control-Allow-Origin * (route.ts:11). Acceptable here because the route serves only public read only game data, sets no credentials, and has no auth or cookies. No Access-Control-Allow-Credentials is set.

### 2. Token exposure
PASS. No runtime token is used. DIRECTOR_META holds only public ids and URLs (director-data.ts:6), and the route explicitly states no runtime Santai token exists (route.ts:256). No process.env, .env files, or secret patterns found in the tree.

### 3. Path traversal in texture and model loading
PASS. Texture URLs are built from static keys with a fixed extension (textures.ts:225-226). Keys come from constants such as body.textureKey (Planet.tsx:73) and literal names (Planet.tsx:84-92, 252), never user input. The GLB path is a constant (Ship.tsx:6). No request controlled path reaches a loader.

### 4. XSS via chat input rendering
PASS. Player and director messages render as escaped JSX text (FlightDirector.tsx:480). No dangerouslySetInnerHTML, innerHTML, or eval is used. The injected STYLES string is a static module constant (FlightDirector.tsx:25, 443), not user data.

### 5. Safe localStorage use
PASS. Writes and reads are wrapped in try/catch (store.ts:102-106, 112-127). Parsed values are checked with Array.isArray and a string type guard (store.ts:118-123). The key is a fixed constant (store.ts:13) and only body id strings are stored. No sensitive data is persisted.

Summary: 5 PASS, 0 FAIL. No blocking issues found.

## 2026-11-30 - Phase 5.1: Endless Runner Core Review

Verdict: FAIL (bank sign inverted, stuck-key input gap, render-time sim read; 3 of 6 checks failed)

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| High | src/game/runner.ts:110 | Bank sign inverted: bankTarget is negative for rightward lateral velocity, and with EndlessRig.tsx:115 (z euler = -bank) the ship leans left while turning right, that is, out of the turn | Remove the leading minus so bankTarget = (r.latVelX / LAT_SPEED) * BANK_MAX_RAD; bank then means roll about forward -Z, positive right, and the rig line stays correct |
| Medium | src/scene/EndlessRig.tsx:90 | Only keydown and keyup are wired; if the window loses focus while a key is held, keyup is lost and the key sticks, steering the ship forever | Add window blur and document visibilitychange listeners that clear keys.current for all tracked keys |
| Medium | src/scene/EndlessRig.tsx:146 | runner.state is read during render to compute ShipModel active; runner mutations never re-render, so active is frozen at false from the ready state and the engine glow never turns on reliably | Detect RunState transitions in useFrame and flip a small React state on change, or drive the glow imperatively |
| Low | src/game/types.ts:142 | Comment divider uses double hyphens, violating the no em dash, no double hyphen rule | Rewrite the divider without hyphens |
| Low | src/scene/EndlessRig.tsx:102 | SteerIntent literal allocated every frame in useFrame, against the zero per-frame allocation rule for the hot loop | Hoist a module level mutable SteerIntent scratch next to camTarget and reuse it |
| Low (advisory) | src/game/runner.ts:16 | 4 space indent conflicts with the repo wide 2 space TypeScript convention seen in system.ts, store.ts and EndlessRig.tsx | Reindent runner.ts to 2 spaces |

Recurring patterns: window keydown listeners must pair a blur and visibilitychange state reset (also missing in FlightRig.tsx and StarfarerApp.tsx, candidate deterministic check). The 4 space indent in runner.ts likely shares the HB-013 root cause (C++ checklist conventions leaking into TypeScript work); consider incrementing HB-013 or opening a sibling entry.

Verified correct: dt clamp to 0.1 s (runner.ts:81), frame independent exponential damping (runner.ts:91-93, 111-112) and analytic speed ramp (runner.ts:88-89), corridor clamping (runner.ts:96-104), restart reset with bestScore preserved (runner.ts:128-141), NaN guard (runner.ts:116-118), zero allocation in stepRunner, RUNNER_TUNING imported not duplicated in EndlessRig, auto start ready to flying with crashed early return (runner.ts:73-85), isEditableTarget guard and R repeat guard (EndlessRig.tsx:76, 81).

## 2026-11-30 - Phase 5.1: Fix Validation (re-review)

Verdict: PASS (all six findings fixed and verified; two trivial notes, no new findings)

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Note | src/scene/EndlessRig.tsx:169 | Render-time createRunner() guard is now redundant since the render binding was removed; getRunner covers the frame loop | Optional: delete line 169 |
| Note | src/scene/EndlessRig.tsx:129 | Engine glow stays on through the crashed state (flying or crashed); restart and ready turn it off | Accepted design; use "flying" only if the wreck should go dark |

Fixes verified: bank sign positive for rightward velocity with an accurate z = -bank convention comment (runner.ts:110-112 against EndlessRig.tsx:139, leans into the turn); blur and visibilitychange key reset with four-listener cleanup (EndlessRig.tsx:93-116); engineOn transition detection after stepRunner with correct false initial value (EndlessRig.tsx:67-68, 127-130, 173); types.ts:142 divider clean with zero double hyphens in the phase files; steerScratch hoisted to module level (EndlessRig.tsx:27, 123-125); runner.ts reindented to 2 spaces. Carry-over advisories remain open (snapshotOf boost speed under-report, OrbitControls drag snap-back, ShipModel import alias). Diagnostics: npx tsc --noEmit and npm run build green per orchestrator.

## 2026-11-30 - Phase 5.1: Security Review

Verdict: PASS (all 8 checks pass; 2 Low advisories and 1 Low a11y note, no Critical/High/Medium findings)

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low (a11y) | src/scene/EndlessRig.tsx:80-82 | preventDefault on Space applies to focused buttons and links because isEditableTarget exempts only INPUT/TEXTAREA/SELECT/contenteditable, so Space cannot activate a focused button while the rig is mounted | Optional: exempt BUTTON and A targets or scope preventDefault to active gameplay; not a security vulnerability |
| Low (advisory for 5.3) | src/game/runner.ts:170-184 | runIsFinite omits bestScore; when persistence hydration lands in Phase 5.3, a corrupt stored value could seed a non-finite bestScore into snapshots | Validate hydrated bestScore as finite and >= 0 (reject or clamp) before assigning |
| Low (advisory) | src/scene/EndlessRig.tsx:146 | Camera lerp uses raw useFrame delta without the finite/positive guard stepRunner has; a non-finite delta would poison the module-level camPos persistently. Delta is clock-derived and not externally controllable, so theoretical | Optional: clamp delta once at useFrame entry, mirroring the MAX_TICK_DT_S pattern |

Check results: keyboard listener lifecycle PASS (add/remove paired with identical handler refs, EndlessRig.tsx:107-116); preventDefault scope PASS (ArrowUp/ArrowDown/Space only, editable-target guard first, EndlessRig.tsx:79-82); isEditableTarget guard PASS (EndlessRig.tsx:79 covers keydown including the KeyR restart); prototype pollution via key codes PASS (writes gated by TRACKED_KEYS whitelist at EndlessRig.tsx:83 before writes at 85 and 90, reads use fixed literals at 123-124, clearKeys iterates own keys only); non-finite input robustness PASS (stepRunner rejects non-finite or <=0 dt at runner.ts:76-78, clamps to 0.1 s at 81, runIsFinite restarts on corruption at 118-120, so Infinity/-1/NaN dt cannot reach the render loop); hot-loop allocation PASS (stepRunner mutates in place with zero allocation; steerScratch/camTarget/camPos/shipEuler module-level at EndlessRig.tsx:22-27; keys map bounded to the 9 whitelist entries; FOV projection updates gated at 161-166); React state churn PASS (setEngineOn fires only on RunState transitions via lastStateRef, EndlessRig.tsx:127-130; listeners registered once in useEffect, never per frame); localStorage/MCP surface PASS (no scope file references localStorage, fetch, WebSocket, or MCP; SolarSystemCanvas.tsx change is the EndlessRig import and mount only; types.ts additions are type-only with no runtime code).

Note: keys is a plain object literal; the TRACKED_KEYS write whitelist plus fixed-literal property reads exclude __proto__/constructor writes even under synthetic KeyboardEvents.

## 2026-12-01 - Phase 5.2: Obstacle Stream, Swept Collision and Rig Wiring Review

Verdict: FAIL (2 Critical, 1 High; both consumers of the fixed-slot active array crash on undefined slots, restart never resets the stream, sweep window shifted one frame)

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Critical | src/scene/ObstacleStream.tsx:86, src/scene/EndlessRig.tsx:168 | Both consumers iterate the full fixed 64-slot active array (stream.ts:236 sparse init) instead of the documented [0, activeCount) live prefix (stream.ts:296-298, docs/tests.md:116). Slots beyond the prefix are undefined or stale records, so the renderer throws TypeError reading o.x and the sweep throws reading o.id on the first gameplay frame (runtime repro: first undefined slot at index 7 with 7 live records). After resetStream the stale slots would additionally render ghost obstacles | Loop to getStream().activeCount in ObstacleStream, and give sweepFrame a live count (or a live-prefix view) from EndlessRig; the pinned activeObstacles contract can stay |
| Critical | src/scene/EndlessRig.tsx:146-156 | resetStream never fires on restart: stepRunner auto-transitions ready to flying (runner.ts:83-85) before the transition check, so state === "ready" is never observed for KeyR restarts (from crash or mid-run). The new run keeps the old live obstacles and old nextRowDistance, so the first flying frame re-collides with the ghost at the ship plane (permanent crash loop) and no rows generate until distance re-climbs to the old nextRowDistance. The only working reset path is the non-finite corruption restart inside stepRunner (runner.ts:118-120) | Observe the restart before stepping: move the state-transition block above stepRunner, or call resetStream in the KeyR handler |
| High | src/scene/EndlessRig.tsx:158,160-168 with src/game/stream.ts:273-288 and src/game/collision.ts:21,99 | The sweep runs after advanceStream, so obstacle z is already the frame-end value while FrameMotion models the obstacle moving dz from frame-start. The swept window equals the next frame's true motion: hits fire up to one frame early (up to 6.2 units before contact at dt 0.1 s) and consecutive windows leave an untested slab of width delta(n+1) minus delta(n) whenever the frame distance delta grows (about 0.6 delta the frame boost activates), so tunneling is possible despite the by-construction claim | Run the sweep before advanceStream so records hold frame-start z |
| Medium | src/game/stream.ts:290 | generateRows is gated on state !== "ready", so it would generate while crashed if the horizon were not already full (strict no-op in practice) | Gate on "flying" |
| Low | src/game/stream.ts:44, src/game/collision.ts:14 | Shared shapes StreamState and FrameMotion are exported outside types.ts, against the 5.1 precedent (Runner, RunnerSnapshot in types.ts); the phase note claims StreamState was appended to types.ts but it lives in stream.ts | Move to types.ts or record a documented exemption; matches open HB-008 (spec to code drift), consider Occurrences 10 to 11 |
| Low | src/scene/SolarSystemCanvas.tsx:14 | makeGlowTexture imported but unused after the SatelliteField and DebrisField unlink | Drop it from the import |
| Low (advisory) | src/game/collision.ts:122 | bestId < 0 doubles as the no-hit sentinel while negative obstacle ids pass the isFinite guard (unreachable with stream ids >= 1) | Use a separate found flag |
| Note | src/game/stream.ts:32,37 | GAP_MAX 55 is unreachable: max predicted arrival speed 62 yields max gap 37.2, so the spacing test bound is trivially true | Retune or drop GAP_MAX |

Verified correct: Newton inversion of the analytic ramp with 4 iterations and non-finite fallbacks (stream.ts:99-119); gap clamp [15, 55] with GAP_MIN fallback (stream.ts:124-130); loop termination via nextRowDistance += gap >= 15 before every continue (stream.ts:171); mulberry32 draw order deterministic (stream.ts:84-90); free-list conservation on spawn, swap-remove despawn and reset (stream.ts:141-157, 276-288, 248-262, pinned by the 10k tick test); collision coefficients with correct dz sign, c <= 0 checked before a === 0, root clamping and earliest-hit selection (collision.ts:88-119); FrameMotion and obstacle finiteness gating (collision.ts:53-81); g_hit reuse documented and read synchronously by the sole caller (collision.ts:28-31, EndlessRig.tsx:168-169); sweep only while flying with fresh frame captures even across dt = 0 frames (EndlessRig.tsx:138-170); per-kind instance counts safe at 0 with CAPACITY write guard (ObstacleStream.tsx:93-115); frustumCulled false justified for rewritten instance matrices; zero per-frame allocation in ObstacleStream useFrame; canvas unlink clean (no remaining SatelliteField or DebrisField imports; SpaceObjects and Planets unaffected); stream imports RUNNER_TUNING and collision declares no tuning; no dash equivalents in comments; 2-space indent and naming conventions hold.

Test quality: stream suites drive real stepping (stepRunner plus advanceStream at dt 0.05 s for up to 10,000 ticks) and collision suites build fresh ObstacleRecord literals per case with g_hit aliasing pinned (expect(h2).toBe(h1)); 28 tests across three suites per tester. Coverage gap: nothing exercises the EndlessRig restart wiring or the two active array consumers, which is where both Critical findings live; route to tester after the fixes.

Recurring patterns: module APIs returning fixed-capacity buffers with a live prefix must be consumed through the count; frame-ordering contracts between a mover module and a sweeper must state whether positions are frame-start or frame-end. No hardening-backlog entry matched twice except the HB-008 spec-to-code drift noted above (orchestrator to decide on increment).

## 2026-12-01 - Phase 5.2: Fix Validation (re-review)

Verdict: FAIL (all 8 round-1 fixes verified real; fix 4 introduced 1 Medium regression; 1 Low restart edge remains)

Fixes confirmed: live-prefix consumers (ObstacleStream.tsx:87-89 with defensive skip, collision.ts:38-45 count guard clamped to [0, obstacles.length] with non-finite to 0, EndlessRig.tsx:174 passes activeCount); reset-once before stepRunner (EndlessRig.tsx:142-147, old post-step call removed, engineOn block unchanged); sweep before advance (EndlessRig.tsx:163-179, sweep window contiguous with advance deltas while flying); generation gate (stream.ts:265-268, doc reworded at 239-243); shape homes moved to types.ts (StreamState 231-252, FrameMotion 255-267, imported at stream.ts:8 and collision.ts:1, no re-exports, section header at 225-227, tests updated at collision.test.ts:7 and stream.test.ts:15); makeGlowTexture dropped (SolarSystemCanvas.tsx:1-18); found flag replaces bestId sentinel (collision.ts:64, 117, 122); GAP_MAX unchanged with defensive-ceiling comment (stream.ts:33-34). 17 collision.test.ts call sites carry correct count args (51, 64, 70, 84, 87, 96, 97, 105, 111, 120, 122, 141, 146, 150, 151, 176, 178); no 2-arg sweepFrame call sites remain.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Medium | src/game/stream.ts:265-268 | Fix 4 froze lastDistance inside the flying gate, so from the second crashed frame onward the move loop (248-263) reapplies the crash-frame delta every frame while the ship is frozen; the obstacle field slides at crash speed and drains via despawn in about 2 seconds, contradicting the documented rule "when it has not grown no obstacle moves" (239-243) | Move `s.lastDistance = r.distance;` out of the `if (r.state === "flying")` block; keep generateRows gated |
| Low | src/scene/EndlessRig.tsx:142-147 | A restart landing in the gap right after the frame that consumed a previous restart (fast double-tap R, or a corruption restart one frame after a reset) observes state ready with ref already ready and fires no resetStream; run 2 starts on run 1 residual stream (nearest obstacle roughly 2 units inside the 40-unit first-hazard guarantee, rng continuing) | Track a restart counter in runner.ts and reset the stream when it changes, or set a pending-reset flag in the KeyR handler |
| Nit | src/game/types.ts:252 | Stray semicolon after the StreamState interface closing brace | Drop it |

First-frame and window analysis sound: rows spawn after the sweep at z <= -(90 - delta_max), hold creation z for the spawn frame, and every subsequent frame delta is swept contiguously; the spawn-frame skip is not an untested slab. Byte-identity of moved shapes verified structurally only (stream.ts and collision.ts untracked). Hardening backlog file absent at the configured path, so no Occurrences incremented; the HB-008 shape-home item is resolved. Toolchain diagnostics (tsc 0, vitest 28/28, build 0) provided by the orchestrator and not re-run by this reviewer.

## 2026-12-01 - Phase 5.2: Round 3 Verdict

Verdict: PASS (both round-2 fixes confirmed closed: the Medium lastDistance regression and the types.ts:252 stray-semicolon nit). `s.lastDistance = r.distance;` now runs at the function tail (src/game/stream.ts:269) outside the flying gate (266-268) that still gates generateRows, with the non-finite guard (246-248), the growth gate (249), and the guard structure unchanged and the doc comment (239-243) matching the new behavior: on crashed frames lastDistance syncs so `r.distance > s.lastDistance` is false and no obstacle moves, on ready frames the assignment is a no-op (distance frozen), and flying behavior is byte-equivalent to round 2. src/game/types.ts:252 now closes StreamState with `}` and zero interface-closing `};` remain in the file. The deferred Low (EndlessRig.tsx one-frame double-restart gap) and the Phase 5.3 handoffs (bestScore finite-validation, Space-key a11y) remain open by orchestrator decision. Diagnostics (tsc exit 0, vitest 28/28, build exit 0) provided by the orchestrator and not spot-verified by the reviewer (no shell access); structural reads and greps were spot-verified by the reviewer.

## 2026-12-01 - Phase 5.2: Security Review

Verdict: PASS (client-side-only phase; no new network, storage, or auth surface). Scope: src/game/types.ts (appended shapes), src/game/stream.ts, src/game/collision.ts, src/scene/ObstacleStream.tsx, src/scene/EndlessRig.tsx, src/scene/SolarSystemCanvas.tsx, package.json + vitest.config.ts, and the three vitest test files.

| Severity | File:Line | Issue | Fix |
|----------|-----------|-------|-----|
| Low | src/scene/ObstacleStream.tsx:90-92 | Renderer trusts the stream's finite-field invariant: `useFrame` writes `o.x/y/z`, `o.yaw`, `o.spin`, `o.radius` into the dummy matrix without an `isFinite` guard (only a falsy-entry skip at :89). Unreachable in practice — every record write (stream.ts:120-129) is finite and `advanceStream` rejects non-finite distance (stream.ts:246-248) before `generateRows` — but a poisoned record would render NaN matrices without a defensive skip | Optional defense-in-depth: skip records with non-finite fields in the render loop, mirroring collision.ts:71-80 |
| Low | src/game/stream.ts:139,146 | `generateRows` terminates under every reachable path (gap clamped to [15, 55] at :99-105, `nextRowDistance` advances before the pool check at :146 vs :164, frozen distance exits the loop), but at unreachable extreme distances (~1e308, ULP > 15) `nextRowDistance += gap` would stop changing value and the `while` could spin forever. No app input path reaches this: distance grows by speed*dt per frame only | Optional defense-in-depth: cap generated rows per call (e.g. 32) |

Per-check results: (1) Numeric robustness PASS — advanceStream non-finite distance early-return (stream.ts:246-248), gap/arrival-speed non-finite fallbacks (:84-86, :90-93, :101-104), sweepFrame count clamp (collision.ts:43-45), motion-field gate (:47-57), per-obstacle field gate (:71-80), discriminant and t∈[0,1] clamping (:100-111), EndlessRig dt clamp (EndlessRig.tsx:136) with sim gated on dt > 0 (:139). (2) DoS/growth PASS — pool fixed at 64 (stream.ts:29, :197-214) with strict free/active conservation, renderer and sweep loops bounded (ObstacleStream.tsx:87, :96/:100/:104; collision.ts:66), test script local-only and unreachable from the app bundle. (3) Supply chain PASS — vitest ^3.2.4 dev-only (package.json:28), lockfile pins 3.2.7 with "dev": true (package-lock.json:3221-3225), no lifecycle scripts (package.json:5-10), vitest imported only by *.test.ts and not reachable from Next.js entry points; vitest.config.ts node-environment include limited to src/**/*.test.ts. (4) Event listener hygiene PASS — four listeners added (EndlessRig.tsx:123-126) and all four removed (:128-131); preventDefault limited to ArrowUp/ArrowDown/Space behind the isEditableTarget guard (:95-98), scope unchanged. (5) Sensitive surfaces PASS — localStorage remains only in src/game/store.ts:103,113 (previously reviewed); no process.env, secrets, MCP, or storage references in any new file (stream.ts and collision.ts are pure; ObstacleStream.tsx is three.js-only).

Recurring pattern note for later phases: the isFinite-gating idiom (validate at function entry, skip bad records, clamp derived values) used in stream.ts and collision.ts should be reused for Phase 5.3 pickups/boost/crash-loop inputs.
