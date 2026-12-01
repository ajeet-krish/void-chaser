# Starfarer Reviews

Last updated: 2026-11-30 (fix validation)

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
