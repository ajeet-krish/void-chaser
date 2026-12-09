# Starfarer Test Results

Last updated: 2026-12-02 (Round 6 gate)

## 2026-11-25 - Verification: tsc, build, MCP smoke

Source SHA: 79a4fc2341a33873b89771707449e555d6da8a0f

| Test | Verdict | Notes |
|------|---------|-------|
| `npx tsc --noEmit` | PASS | exit 0, no type errors |
| `npm run build` | PASS | Next.js 16.4.6, compiled, 4/4 static pages, `/api/mcp` dynamic |
| MCP smoke: tools/list on `/api/mcp` | PASS | 8 tools returned, all 4 new tools present |

Smoke test: `npm run smoke` runs `tools/mcp-smoke.mjs`, which spawns its own production server on port 3199 (`node node_modules/next/dist/bin/next start -p 3199`) and POSTs `{jsonrpc:"2.0",id:1,method:"tools/list"}` to it.

Output (current smoke contract): `npm run smoke` runs `tools/mcp-smoke.mjs`, which performs 12 checks (server reachable, `tools/list` count >= 8, required tool names present, 5 new honesty declarations, 3 retained declarations, and `verify_kernel`) and prints `SMOKE PASS (12/12)` on full pass or `SMOKE FAIL (n/12)` otherwise; exit code 0 only on a full pass.

Coverage summary: type check, production build, and JSON-RPC tools/list endpoint with get_system_catalog, get_director, get_honesty, get_texture_credits. No failures. No source files modified.

## 2026-12-01 - Phase 5.1: Test Report

Source SHA: 404a1770b95ea7f1d200893b2219c2ec8c0935af

Harness: zero-dependency Node 26 type-stripping script (`runner_test.mts`) placed in `$TMPDIR/opencode/phase51/`, importing `src/game/runner.ts` directly. No dependency added to package.json; nothing under src/ modified.

| Test | Verdict | Notes |
|------|---------|-------|
| T1 Auto-start: ready to flying, distance > 0 | PASS | after first 0.05 s step: distance=1.2523110552895256, speed=25.046221105790508 |
| T2 Speed ramp at 50 s vs analytic, max <= SPEED_MAX | PASS | speed=51.39932251617278 vs expected=51.399322516172965, diff=1.85e-13; maxSpeed=51.3993 <= 62 |
| T3 Ramp saturates at 10000 s: within 0.5 and strict < SPEED_MAX | FAIL | speed=62.0 exactly, gap=0. Half of the assertion (within 0.5, never exceeds) passes; strict < is unrepresentable in IEEE-754. See failure analysis 1 |
| T3s Supplementary: strict < SPEED_MAX at 1000 s | PASS | gap=5.138574010743469e-10 > 0, speed=61.99999999948614 |
| T4 Frame-rate independence: 1000 x 0.01 s vs 100 x 0.1 s | FAIL | d(0.01s)=292.66607909573304, d(0.1s)=293.03420698928505, abs diff=0.36812789355201403, rel=0.125626% > 0.1%. See failure analysis 2 |
| T5 Corridor clamp +X, -X, +Y, -Y (4 cases, 60 s each) | PASS | lateralX=6, lateralX=-6, lateralY=4, lateralY=-4, all exact, other axis never escaped |
| T6 Steering responsiveness after 1 s of dx=+1 | PASS | latVelX=19.974547323973205 vs LAT_SPEED=20, rel err 0.1273% |
| T7a Bank sign dx=+1 never negative, converges positive | PASS | min bank=+0.03046233697376109, final=0.6999413201228778 |
| T7b Bank sign dx=-1 never positive, converges negative | PASS | max bank=-0.03046233697376109, final=-0.6999413201228778 |
| T7c Bank at rest returns to 0 within 0.01 after 3 s | PASS | bank after 3 s rest=5.867721300446554e-5 |
| T8a applyBoost sets boostRemainingS | PASS | boostRemainingS=4 (= BOOST_DURATION_S) |
| T8b Boost expires after 5 s | PASS | boostRemainingS=0 after 100 x 0.05 s |
| T8c Boosted vs unboosted distance gain ratio | PASS | gain 53.69498597137476 vs 33.559366232109255, ratio=1.5999999999999985 (= BOOST_FACTOR 1.6) |
| T9 Crash: frozen under further steps, idempotent | PASS | distance frozen at 136.20408354648492 across 50 post-crash steps, byte-identical state, second crash() no-op |
| T10 Restart zeroes run fields, keeps bestScore | PASS | runT/distance/speed/lateralX/lateralY/latVelX/latVelY/coins/score/boostRemainingS/bank all 0, state=ready, bestScore=4242 preserved |
| T11a Invalid dt (NaN, Inf, -Inf, -1, 0) no-op | PASS | JSON state snapshot byte-identical after each invalid step |
| T11b 10000 mixed-intent steps stay finite | PASS | all 11 numeric fields finite, runT=500.0000000000555, distance=29521.143376934266 |
| T11c runIsFinite guard resets corrupt field | PASS | distance=NaN injected -> next valid step restarts run: state=ready, distance=0, bestScore=777 kept |
| Static: EndlessRig imports RUNNER_TUNING | PASS | import line 7, use line 153; zero tuning literals duplicated (only camera/FOV constants present) |
| Static: 4 listeners registered, 4 cleaned up | PASS | keydown, keyup, blur, visibilitychange registered and removed symmetrically (lines 107-110 / 112-115) |
| Static: steerScratch reused | PASS | module-scope decl line 27, mutated per frame lines 123-124, only one `dx:` literal in the file |
| Static: SolarSystemCanvas mounts EndlessRig | PASS | import line 13, JSX line 172 |
| `npx tsc --noEmit` | PASS | exit code 0 |

Coverage summary: 21 harness cases, 19 PASS / 2 FAIL, covering all 12 required stepRunner test areas plus supplementary checks (strict asymptotic gap at a representable horizon, per-axis corridor clamps, finiteness guard), 4 static checks of EndlessRig and its mount, and the type check. Item 12 (zero-allocation contract) was skipped per plan and is covered by review: all scratch objects are module-scope (camTarget, camPosTarget, camPos, shipEuler, shipQuat, steerScratch) with no per-frame allocations in useFrame. Harness runs from scratch space only; no files added to the repo.

Failure analysis:

1. T3 (strict < SPEED_MAX after 10000 s): observed speed is exactly 62.0 (gap 0). Root cause: the ramp gap is 37*exp(-250) ~ 1e-107, far below ulp(62) ~ 7.1e-15, so `SPEED_MAX - gap` rounds to exactly SPEED_MAX in double precision. The simulation never exceeds SPEED_MAX (T2 and T3s confirm strict < at 50 s and 1000 s). Suggested fix: relax the assertion to `speed <= SPEED_MAX` (the correct numeric asymptote) or check strict < at a horizon under ~1450 s. Test-spec artifact; no src change needed.

2. T4 (distance within 0.1% across step sizes): observed relative difference 0.125626%, above the 0.1% threshold. Root cause: distance accumulates as a right-endpoint Riemann sum whose truncation error is O(dt); the dt=0.1 sum overshoots the dt=0.01 sum by (0.1-0.01)/2 * (f(10)-f(0)) = 0.045 * 8.1844 = 0.3683, matching the observed 0.36813 almost exactly. Speed and runT are frame-rate independent by construction (pure functions of accumulated time), so the ramp itself is frame-rate independent; only the integrated distance carries the O(dt) term. Suggested fix: raise the distance tolerance to 0.15% (observed 0.1256%), or assert frame-rate independence on speed/runT instead of distance, or lengthen the horizon (relative error shrinks to about 0.03% at 100 s). Test-spec tolerance slightly too tight; no src change needed.

Neither failure matches an open entry in the hardening backlog (grep for runner/frame-rate/speed_max/saturat returned no matches). Both are assertion-tolerance artifacts of the spec, not simulation defects.

### Phase 5.1 test amendments

Re-run of the harness after amending the two assertions identified above: **21/21 PASS** (harness exit 0), `npx tsc --noEmit` exit 0. No source code changed; only the scratch harness outside the repo was edited.

| Test | Amended tolerance | Why |
|------|-------------------|-----|
| T3 | `speed <= SPEED_MAX` instead of strict `speed < SPEED_MAX` at the 10000 s horizon; strict `<` retained in T3s at 1000 s | At 10000 s the ramp gap is 37*exp(-250) ~ 1e-107, far below ulp(62) ~ 7.1e-15, so IEEE-754 doubles round the speed to exactly SPEED_MAX. `<=` is the correct numeric statement of "never exceeds"; the strict inequality is verified at the representable 1000 s horizon (gap=5.14e-10 > 0). |
| T4 | speed and runT frame-rate independence asserted to 1e-9 (observed deltas ~1e-13); distance frame-rate independence at 0.15% relative tolerance at the 10 s horizon (observed 0.1256%) | speed and runT are pure functions of accumulated time, so they are frame-rate independent to floating-point noise. distance accumulates as a right-endpoint Riemann sum with O(dt) truncation: the dt=0.1 sum overshoots the dt=0.01 sum by ~(0.1-0.01)/2 * (f(10)-f(0)) = 0.3683, matching the observed 0.36813. The prior 0.1% threshold sat below this term; 0.15% documents what the integrator actually guarantees at 10 s (the relative gap shrinks toward ~0.03% at 100 s). |

Handoff to Phase 5.2 (vitest invariants): encode `speed <= SPEED_MAX` (never exceeds, with strict `<` checked at a representable horizon), distance frame-rate independence at 0.15% relative tolerance at 10 s (documenting the O(dt) right-endpoint term), and the ramp closed-form `speed(t) = SPEED_MAX - (SPEED_MAX - SPEED_START) * exp(-t / SPEED_TAU_S)` within 1e-9 absolute.

## 2026-12-01 - Phase 5.2: Test Report

Source SHA: 70f6d5497b22ae22e91a175b0fd585927f17b013 (HEAD, commit includes clean tracked runner.ts d3a7f28589afbda43d4df965aed830174926b122). Working-tree state at test time: stream.ts 6cc33839e9b98da50a05ee8a30a46ba7940c1345 and collision.ts b5a72757a4ad378eefa0a2b3964ec75d815bd442 are new untracked Phase 5.2 modules, types.ts 063dc1ecc5bcf34abb0c74be19886a878e7700df carries the uncommitted obstacle type additions.

Suites added (only files under src/game/, no production module touched): runner.test.ts (13 cases), stream.test.ts (8 cases), collision.test.ts (7 cases). Commands: `npx vitest run` exit 0, 28/28 pass; `npx tsc --noEmit` exit 0.

| Test | Verdict | Notes |
|------|---------|-------|
| 1 Auto-start ready to flying, distance > 0 | PASS | first 0.05 s step: state flying, distance 1.2523110552895256, speed 25.046221105790508 equals closed form exactly (diff 0) |
| 2 Ramp closed form at 50 s within 1e-9, never exceeds SPEED_MAX | PASS | speed 51.3993225161726 vs closed form diff 0; runT 49.99999999999862 (|dT| 1.38e-12); maxSpeed 51.3993 over 5000 steps, 0 exceedances |
| 2b Strict < SPEED_MAX at 1000 s | PASS | speed 61.99999999948614, gap 5.138574010743469e-10 in (4e-10, 1e-8), 0 steps at or above 62; strict < deliberately not asserted beyond ~1450 s (gap rounds below ulp(62)) |
| 3 Frame-rate independence 1000x0.01 vs 100x0.1 | PASS | runT delta 1.49e-13, speed delta 1.07e-13 (both < 1e-9); distance 292.66607909573304 vs 293.03420698928505, rel 0.125626% < 0.15% (O(dt) right-endpoint term) |
| 4 Corridor clamps exact at +/-6, +/-4 | PASS | 4 cases x 60 s, final values exactly 6, -6, 4, -4; no step ever left the box |
| 4b Steering reaches 95% of LAT_SPEED in 1 s | PASS | latVelX 19.974547323973205 >= 19 after 1 s (target 20) |
| 4c Bank sign and return to rest | PASS | rightward min bank +0.03046233697376109, max 0.6999999973358821 <= 0.7; leftward max -0.03046233697376109; after 3 s rest bank 5.867987700125951e-05, latVelX 4.12e-08 |
| 5 Boost ratio 1.6 within 1e-6 | PASS | 80 boosted steps: per-window ratio 1.6, total ratio 1.6; boost clock 5.84e-15 after 4 s then exactly 0 one step later; repeated applyBoost does not stack |
| 5b Crash freezes | PASS | byte-identical JSON across 50 post-crash steps; second crash() no-op |
| 5c Restart zeroes run fields, keeps bestScore | PASS | all 11 run fields 0, state ready, bestScore 4242 preserved |
| 5d Invalid dt no-op (NaN, Inf, -Inf, -1, 0) | PASS | JSON state byte-identical after each invalid step |
| 5e 10,000 mixed-intent steps finite | PASS | state flying, runT 596.589, distance 38296.71110232665, speed 61.99998767409099 <= 62, all 11 numeric fields finite, |lateralX| 0.109 <= 6, |lateralY| 2.813 <= 4 |
| 5f Non-finite corruption guard | PASS | injected distance NaN resets on next step: state ready, distance 0, bestScore 777 kept |
| 6 Stream determinism (seed 12345, 200 ticks) | PASS | identical 1014-record sequences byte-for-byte; seed 987654321 produced 1088 records, diverged |
| 7 Passability: <= 2 of 3 columns per row | PASS | 4000-tick run: 446 distinct rows observed, every per-tick and union group <= 2 columns, all x in COL_X |
| 8 First hazard: no spawnDistance < 40 | PASS | min spawnDistance over 3000 ticks exactly 40 |
| 9 Two-block discipline | PASS | 6000-tick run: 180 two-block rows (rule exercised); 0 rows with 2 blocks below distance 300; 0 adjacent two-block pairs over the 501-row complete order (breathers included) |
| 10 Spacing bounds [15, 55] | PASS | 331 generated rows; all deltas after the initial-fill span in [17.079, 37.052] subset of [15, 55]; 0 violations |
| 10b Late spacing wider than early | PASS | mean gap 17.5203 (rows spawned before runner distance 100) vs 36.0144 (after 3000), late > early |
| 11 Bounded pool over 10,000 ticks | PASS | max live 7 <= 16; activeCount <= 64 and activeCount + free.length = 64 at every tick (0 violations); distance 29520.93 |
| 12 Despawn behind z > 12 | PASS | max live z 11.988355267391853 <= 12 at all tick boundaries; first row observed spawning then gone by run end |
| 13 Reset reseeds | PASS | pristine scalars (rngState = seed, nextRowDistance 40, idCounter 1, free 64, flag false) restored; first 50 ticks replay record-for-record identical after a 500-tick dirty run |
| 14 Tunneling regression | PASS | endpoints outside for both hull spheres at both frame ends (1.7029 and 1.4116 vs sumR 1.4; 1.5811 and 2.8623 vs sumR 1.2); sweep hit id 42 at distance 100.58038475772933 in [100, 101.65] |
| 15 Grazing miss | PASS | x 1.45 obstacle: sweepFrame null |
| 16 Gap threading | PASS | obstacles at x -2 and +2, r 0.9: sweepFrame null |
| 17 Earliest hit ordering | PASS | near (z -3.0) enters t 0.242 at distance 0.40, far (z -3.92) enters t 0.800 at distance 1.32; near wins in both array orders |
| 18 Distance interpolation | PASS | tunneling hit in [100, 101.65]; overlap at frame start yields distance0 exactly (7); later contact yields larger distance; reused HitEvent confirmed by reference identity |
| 19 Non-finite obstacle fields | PASS | NaN x/y/z/radius/id and negative radius each return null without throwing; mixed array still hits the valid obstacle (id 99); NaN/Inf motion fields short-circuit to null |
| 20 Ship lateral motion | PASS | both discrete endpoints of the x 0 to 3 segment outside both spheres; static frame null; swept frame hits id 5 at distance 100.634 |
| `npx tsc --noEmit` | PASS | exit 0 |
| Mutation sanity (scratch copies only) | PASS | 4 seeded bugs in copies caught by 8 test failures: corridor half-width 6 changed to 100 (clamp test), gap upper clamp removed (spacing test), first hazard row start 40 changed to 0 (first-hazard, spacing, despawn tests), sweep entry window tEnter > 1 relaxed to tEnter > 0 (tunneling, earliest, interpolation, ship-motion tests) |

Coverage summary: 28 cases across the 20 required items, 28 PASS, 0 FAIL. Runner: auto-start, closed-form ramp, speed ceiling, strict gap at representable horizon, frame-rate independence, corridor clamps, steering response, bank sign and decay, boost ratio and expiry, crash freeze, restart with bestScore, invalid dt no-op, mixed-step finiteness, corruption guard. Stream: determinism and seed divergence, passability union plus per-tick snapshots, first-hazard floor, two-block placement and adjacency over the complete row order including breathers, spacing bounds and speed-driven widening, pool capacity and free-list conservation, despawn at tick boundaries, reset replay. Collision: worked tunneling example with explicit endpoint disproof, grazing and threading nulls, earliest-hit ordering independent of array order, distance interpolation bounds and monotonicity, non-finite and negative-field skipping, ship lateral sweep with both endpoints clear. Invariants exercised: speed <= SPEED_MAX, activeCount + free.length = POOL_CAPACITY, z <= DESPAWN_BEHIND, per-row column occupancy <= 2, gaps within [GAP_MIN, GAP_MAX]. No production bug was found; the only files changed by this phase's testing are the three new test files and this docs/tests.md section.

Test-design notes (not production defects): (a) activeObstacles returns the fixed POOL_CAPACITY-slot array, so live-count assertions use the documented [0, activeCount) prefix rather than array.length, which is always 64; (b) the first advanceStream fills the horizon atomically (rows at 40, ~56, ~72, ~88 in one call), so the spacing test exempts that single multi-gap span alongside the 0 to 40 pre-roll, and every later delta is exactly one generated gap; (c) the early-spacing window is rows with spawnDistance < 100 + HORIZON, which is exactly the set generated while the runner distance was below 100 given the ~90 unit generation horizon.

API-driven test updates (2026-12-01, coordinated signature changes only, no assertion changes): FrameMotion import moved from collision.ts to types.ts, sweepFrame call sites gained the required count argument (fixture array lengths), StreamState import moved from stream.ts to types.ts; `npx vitest run` exit 0 (28/28), `npx tsc --noEmit` exit 0.

## 2026-12-01 - Phase 5.3: Test Report

Phase 5.3 (pickups, boost discipline, crash-loop scoring and best-score persistence) test update. Test files only: `src/game/stream.test.ts` (repaired bound test, `rowsSinceBoost` added to the reset scalars, 4 new suites), `src/game/runner.test.ts` (1 new suite), `src/game/score.test.ts` (new file, 7 cases). No production module was modified; production SHAs (`stream.ts` b56595e, `runner.ts` b74c4d2, `score.ts` fee00ee) were verified identical before and after the mutation run.

### Tests Written

| Test Name | Type | What It Tests |
|-----------|------|---------------|
| stream pool bounds (repaired) | invariant | 10,000 ticks: live records <= derived dressed bound 36, activeCount <= POOL_CAPACITY, free-list conservation |
| stream coin dressing | invariant | coin fields (spawnDistance >= 40, x in COL_X, radius 1.4, spin 0, y 0), single-column coin groups disjoint from hostile row distances, every dressed row (>= 52) has all 3 coins in a column no hostile of that row occupies, no orphan coins |
| stream boost discipline | invariant | boost rows carry no hostile record, consecutive boosts >= 8 * GAP_MIN = 120 apart, every complete 3000-unit bucket late in a 5000-tick run holds >= 1 boost |
| stream record removal | unit | removeRecord on a live id: true, activeCount -1, free +1, conservation kept, findById null, record not double-listed; repeat removal and an unissued id return false and change nothing |
| stream hostile classification | unit | isHostile table covering all five ObstacleKinds |
| runner coin scoring | unit | collectCoin is a no-op in ready and crashed, credits only while flying with floor(distance) + 10 * coins, the next normal step keeps the increment |
| score formula (2 cases) | unit | scoreFor floor formula; non-finite distance or coins degrade to 0 instead of NaN |
| score persistence round trip | integration | saveBest/loadBest against a stubbed localStorage under key starfarer:bestScore, reload in a fresh module instance, monotonicity |
| score input validation (2 cases) | unit | NaN/negative/infinite/non-number rejected by saveBest (no write); missing/malformed/out-of-range payloads rejected by loadBest returning 0, with session-memory fallback |
| score storage failure (2 cases) | unit | setItem throwing (private mode): no throw, memoryBest still updates, loadBest degrades to memory; write attempted exactly once |

### Test Results

```
 RUN  v3.2.7 /Users/ajeet/Projects/Hackathons/launch-lab-3d
 ✓ src/game/collision.test.ts (7 tests)
 ✓ src/game/score.test.ts (7 tests)
 ✓ src/game/runner.test.ts (14 tests)
 ✓ src/game/stream.test.ts (12 tests)
 Test Files  4 passed (4)
      Tests  40 passed (40)
npx tsc --noEmit exit 0
```

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` | exit 0; "Test Files 4 passed (4), Tests 40 passed (40)" (was 27/28 with 1 failure) | HEAD 366d8f0612762646bd25f25a61e04c2ba32b2b86; stream.ts b56595e6, runner.ts b74c4d24, score.ts fee00eeb |
| Per-test listing | `npx vitest run --reporter=verbose` | exit 0; 40 checkmarks, 0 failures; slowest: coin dressing 27 ms, passability 19 ms, stream total 60 ms | same as above |
| Type gate | `npx tsc --noEmit` | exit 0 (4 test files type-check under strict mode) | same as above |
| Invariant check (physics/sim) | free-list conservation loop inside the pool-bounds test: `activeCount + free.length === POOL_CAPACITY` at every tick | 0 violations across 10,000 ticks; max live 25 <= derived bound 36; final distance 29520.93 | stream.ts b56595e6 |
| Mutation sanity (scratch, restored) | 5 in-place mutations of production files, targeted suite run, backup restored, `diff` clean | 5/5 caught: coin column (1 fail), boost cooldown 8 to 2 (1 fail), collectCoin state gate removed (1 fail), scoreFor floor dropped (2 fails), validation `>= 0` dropped (1 fail) | production SHAs identical after restore |

### Per-Test Results

| Test | Verdict | Duration | Notes |
|------|---------|----------|-------|
| stream pool bounds: 10,000 ticks within dressed bound 36 (repaired) | PASS | 1 ms | derived bound `floor((90+12)/15)+1 = 7 rows * (2 hostile + 3 coins) + 1 boost = 36`; observed max live 25; conservation 0 violations; distance 29520.93 |
| stream coin dressing | PASS | 27 ms | 2,181 distinct coins over 10,000 ticks; 0 field violations; min coin spawnDistance 43.847 >= 40; 727 dressed hostile rows, 0 missing coin groups, 0 column violations, 0 orphan coins |
| stream boost discipline | PASS | 2 ms | 17 boosts over 5,000 ticks; 0 boosts on hostile rows; min boost spacing 288.30 >= 120; complete late 3000-unit buckets hold 4, 4, 2; final distance 14023.78 |
| stream record removal | PASS | 0 ms | live id: true, counts 15 to 14 active / 49 to 50 free (conservation 64), findById null, 0 live occurrences, exactly 1 free occurrence; repeat and unissued ids false; 500 post-removal ticks conserve |
| stream hostile classification | PASS | 0 ms | 5-entry table: asteroid/satellite/debris true, coin/boost false |
| stream passability (verified, unchanged) | PASS | 19 ms | still passes with coins: coins sit at row-12/-8/-4, never at a row distance, and each coin group is single-column, so every spawnDistance group stays <= 2 columns; no update needed |
| stream determinism / first hazard / two-block / spacing / despawn / reset (unchanged, reset now also covers rowsSinceBoost) | PASS | 9 ms | pristine scalars include `rowsSinceBoost = 0`; 500-tick dirty run then record-for-record replay |
| runner coin scoring (new) | PASS | 0 ms | ready no-op, flying credits (floor(distance) + 10 * coins), crashed no-op, restart no-op, next step keeps `score - floor(distance) = 10` |
| score formula: floor + non-finite guard (2 cases) | PASS | 4 ms | 123.9/4 -> 163; NaN/Inf inputs never leak NaN out |
| score round trip | PASS | 2 ms | empty -> 0; saveBest(420) writes `"420"`; fresh instance reloads 420; 419 ignored; 421 persists and reloads |
| score saveBest rejection | PASS | 0 ms | NaN, -5, +/-Infinity, "999", null ignored with 0 writes; equal/lower values ignored |
| score loadBest rejection | PASS | 0 ms | missing key and 8 malformed payloads (empty, NaN, -5, "abc", true, null, array, 1e999) -> 0; valid 750 accepted; later garbage falls back to memory 750 |
| score storage failure (2 cases) | PASS | 2 ms | full blockage: no throw, memoryBest 999 kept, loadBest 999, regression refused; partial blockage: write attempted exactly once then fails, memory 640, loadBest 640 |
| collision suite (unchanged) | PASS | 2 ms | 7/7 |
| runner suite (unchanged) | PASS | 7 ms | 13/13 |
| `npx tsc --noEmit` | PASS | n/a | exit 0 |
| `npx vitest run` | PASS | 257 ms | exit 0, 40/40 |

### Failure Analysis (resolved and reported)

| Test | Root Cause | Suggested Fix |
|------|-----------|---------------|
| stream pool bounds (previously "live rows <= 16") | Test-design defect, not a production bug: the hardcoded 16 predates Phase 5.3 dressing, which adds up to 3 coins per hostile row plus one boost; observed max live rose from 7 to 25 | Fixed as specified: bound derived in-test from tuning constants as `floor((HORIZON + DESPAWN_BEHIND) / GAP_MIN) + 1 = 7` rows times `(2 + 3)` records plus `1` boost = 36, asserted alongside `activeCount <= POOL_CAPACITY`; the free/active conservation assertion was kept byte-for-byte |
| Task assertion "every coin has spawnDistance >= 52" (verification deviation) | The 52 threshold keys the dressed ROW (`rowDistance >= FIRST_HAZARD_DISTANCE + COIN_LEAD_FIRST`); coins are placed at `row - 12 + i * 4`, so the earliest coin of the first dressed row (about 55.85 with seed 12345) sits near 43.85. Measured: 3 of 2,181 coins below 52, minimum 43.847. This matches the stated production rule "rows dress hostile rows (spawnDistance >= 52)" and is not a production bug | Test asserts the verified invariants instead: every coin spawnDistance >= FIRST_HAZARD_DISTANCE (40, guaranteed by the row gate), plus a reverse rule that every observed coin distance leads some hostile row >= 52, plus the forward free-column rule for all 727 dressed rows. If the orchestrator intended coins themselves to never spawn below 52, that is a production change for backend-dev, and this test is the one to flip |
| Advisory (deliberately not asserted): `loadBest` adopts any valid stored value | `score.ts loadBest` assigns `best = parsed` whenever storage is readable, so in a partial storage failure (setItem throws but getItem still returns an older value, the historical Safari private-mode shape) a mid-session `loadBest` can lower session memory (memory 800, stored 500, loadBest returns 500). `EndlessRig` calls `loadBest` only at runner creation, so the exposure window is a component re-mount after a failed save | Not asserted, so a future fix will not break the suite; reported for orchestrator decision. Candidate fix: in `loadBest`, only raise `best` (`if (parsed > best) best = parsed`), or keep storage authoritative at startup only |

Mutation sanity: 5/5 seeded production defects were caught by the new tests (coin column shift, boost cooldown 8 to 2, collectCoin state gate removal, scoreFor floor removal, `>= 0` validation removal); every mutation was restored from backup and `diff`-verified clean, with production SHAs unchanged.

### Coverage Summary

40 cases across 4 suites, 40 PASS, 0 FAIL (up from 28 with 1 failure). New coverage: coin dressing invariants (fields, free-column placement, parent-row threshold, no orphans), boost discipline (breather rows, 8-row cooldown as a 120-unit spacing floor, steady 3000-unit supply), removeRecord/findById lifecycle and conservation, isHostile classification, collectCoin state gating and score persistence across a normal step, scoreFor formula plus non-finite guard, localStorage round trip, input rejection on both save and load, and private-mode degradation. Phase 5.3 integrates with the Phase 5.2 suites: the passability, two-block, spacing, determinism, first-hazard, despawn and reset tests were re-run unchanged and all still pass with dressing present; the reset test now also proves `rowsSinceBoost` restarts at 0. Invariants exercised: activeCount + free.length = POOL_CAPACITY, live records <= dressed bound 36, z <= DESPAWN_BEHIND, per-group column occupancy <= 2, boost spacing >= 8 * GAP_MIN, score = floor(distance) + 10 * coins, best score monotonic and finite. Test files changed by this phase: the three `src/game/*.test.ts` files listed above; this docs/tests.md section is appended only.

## 2026-12-01 - Playtest round 2: Test Report

Playtest round 2 production changes (SPEED_START 25 -> 18, Runner.shield lifecycle, PICKUP_RADIUS 1.4 -> 1.1, COIN_DRESS_CHANCE 0.45 probabilistic coin dressing, shield-ring dressing with 12-row cooldown and boost XOR, ObstacleKind/CollectKind "shield", StreamState.rowsSinceShield). Test files only: `src/game/runner.test.ts` (14 -> 17 cases) and `src/game/stream.test.ts` (12 -> 13 cases). No production module was touched by testing; production SHAs verified identical before, during and after the mutation run.

Source SHAs at test time: HEAD 5d0a14ac55fd1b1d7392af74250176d03eb5905 (round-2 changes uncommitted); runner.ts 67945384586efe0bb3a58df4e8f83163e4a30622eb09f531c3edf62d1258b7fe, stream.ts b6aea311b8821060f3d2a7d13fc8aa787a7ce985e1c69463f4b3b1120e987efd, types.ts 18cf17bcc36a90c3763d33c7677d3f1fd4ccd293d3a2f57c00c55b3b3f4283f9, collision.ts 2b3b1f8ffc250762a8da63cf8b633688dfa99be32de4678c40fc34d0280bec27, score.ts 31f52ced328d524d63f8a841165c3adb378bf59049e0b449f7180c0243b96989. Test SHAs: runner.test.ts 0c7aad7576e4096b233f8885d7528e4e153f58838696b66d7b3bd9f053e14d69, stream.test.ts 780737b4a04023f544059c4553017c54ab729df51a04a78646bb61ac33671db4, collision.test.ts 67a67ee04e1fdaadc7989815c72f718c0865ed4a5783395ab3db2dcffca7ebb6, score.test.ts 54701c74e179681ad10a67db65d06583d1719fdc6649ba9493959ca576036fef.

Gate results: `npx vitest run` exit 0 (44/44, up from baseline 36/40 with 4 round-2 drift failures); `npx tsc --noEmit` exit 0.

### Tests Written

| Test Name | Type | What It Tests |
|-----------|------|---------------|
| runner shield lifecycle (3 cases) | unit | createRunner shield true + snapshotOf mirror; absorbHit consumes exactly once (second call false) with recharge via collectShield; collectShield gated to flying (ready/crashed no-ops) and restart restores a spent charge |
| runner tuning pin | unit | SPEED_START is exactly 18, SPEED_MAX 62 and SPEED_TAU_S 40 unchanged, one-step ramp matches closed form with the new start |
| stream shield discipline | invariant | 15,000-tick run: shields only on breather rows (no hostile shares spawnDistance), mapped generated-row gaps >= SHIELD_COOLDOWN_ROWS 12, distance gaps >= 12 * GAP_MIN, radius 1.1 at (0,0) spin 0, at most one pickup (boost or shield) per breather row, rowsSinceShield/rowsSinceBoost equal the captured rows since each kind's last placement |
| stream coin dressing (reworked) | invariant | dressed fraction band [0.25, 0.65] over 500+ eligible rows (45% gate), per-dressed-row free-column/lead-distance/field rule held exactly, no coin group before FIRST_HAZARD_DISTANCE + 12, no orphans |
| stream spacing clamp pins (extended) | invariant | SPEED_START * ROW_INTERVAL_S = 10.8 < GAP_MIN and the observed minimum real gap pins exactly at GAP_MIN |
| reset scalar extension | invariant | streamScalars now includes rowsSinceShield, pristine after resetStream |
| isHostile 6th kind | unit | shield classified non-hostile, table covers all 6 ObstacleKinds |

### Test Results

```
 RUN  v3.2.7 /Users/ajeet/Projects/Hackathons/launch-lab-3d
  ✓ src/game/collision.test.ts (7 tests) 5ms
  ✓ src/game/score.test.ts (7 tests) 17ms
  ✓ src/game/runner.test.ts (17 tests) 10ms
  ✓ src/game/stream.test.ts (13 tests) 50ms
  Test Files  4 passed (4)
       Tests  44 passed (44)
npx tsc --noEmit exit 0
```

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` | exit 0; "Test Files 4 passed (4), Tests 44 passed (44)" (baseline before updates: exit 1, "Tests 4 failed 36 passed (40)") | HEAD 5d0a14ac; runner.ts 67945384586e, stream.ts b6aea311b882 |
| Per-test listing | `npx vitest run --reporter=verbose` | exit 0; 44 checkmarks, 0 failures; stream suite 50ms, coin dressing 21ms, shield discipline 9ms | same as above |
| Type gate | `npx tsc --noEmit` | exit 0, no output (4 test files type-check under strict mode) | same as above |
| Invariant (sim cadence) | rowsSinceShield/rowsSinceBoost identity inside the shield suite: counter === captured rows since last placement | matched exactly (rowsSinceShield 37 = 1246 - 1 - 1208 captured ordering; rowsSinceBoost 15), 0 multi-pickup rows, 0 shield-on-hostile rows over 15,000 ticks | stream.ts b6aea311b882 |
| Invariant (conservation + pool) | free-list loop `activeCount + free.length === POOL_CAPACITY` inside pool-bounds test | 0 violations across 10,000 ticks; max live <= derived bound 36 (coins now rarer, bound unchanged) | stream.ts b6aea311b882 |
| Invariant (dressing band) | dressed fraction counted over eligible hostile rows >= 52 in the coin suite | 307/724 = 0.4240 in [0.25, 0.65]; 20,000-tick probe 633/1452 = 0.4360 | stream.ts b6aea311b882 |
| Mutation sanity (scratch, restored) | 9 in-place mutations of runner.ts/stream.ts, targeted suite run, byte restore, SHA-256 verify | 9/9 CAUGHT: SPEED_START 18->25, restart shield=false, collectShield gate removed, absorbHit always-true, COIN_DRESS_CHANCE 0.45->1, SHIELD_COOLDOWN_ROWS 12->4, rowsSinceShield increment removed, boost/shield XOR removed, PICKUP_RADIUS 1.1->1.4; final SHAs match baseline: True True | production SHAs identical after restore |
| Production-bug trace (scratch harness, deleted) | replay of EndlessRig.tsx lines 191-229 frame loop against collision.ts + runner.ts: head-on asteroid r=1.6, dt 0.05 | "frame 0: hit -> absorbed (shield spent, no crash) / frame 1: hit -> CRASH (no shield left)"; same obstacle id, no removeRecord on absorb | EndlessRig.tsx (uncommitted working tree) |

### Per-Test Results

| Test | Verdict | Duration | Notes |
|------|---------|----------|-------|
| runner auto-start (updated) | PASS | 1ms | first-step distance 0.903 > SPEED_START * 0.05 = 0.9 (old floor 1.2 hardcoded for start speed 25) |
| runner speed ramp closed form @50s | PASS | 2ms | uses T.SPEED_START, works with 18 unchanged |
| runner strict < SPEED_MAX @1000s | PASS | 1ms | gap 6.11e-10 = (62-18)*e^-25 in (4e-10, 1e-8); comment updated from 37* to 44* |
| runner frame-rate independence (updated) | PASS | 0ms | distance rel 0.1894% < new 0.25% band; fine 230.738 / coarse 231.176 vs closed form 230.689 (errors 0.049 / 0.486); literal 290 replaced with SPEED_START * 10 and closedFormDistance(10) |
| runner corridor/steering/bank (3, unchanged) | PASS | 3ms | clamps exact, 95% LAT_SPEED, bank sign and decay |
| runner boost ratio (unchanged) | PASS | 0ms | 1.6 within 1e-6 |
| runner crash freeze (unchanged) | PASS | 1ms | byte-identical JSON |
| runner restart (extended) | PASS | 1ms | absorbs shield first (false after), restart restores shield true, bestScore 4242 kept |
| runner invalid dt / mixed finite / corruption (3, unchanged) | PASS | 3ms | no-ops and finiteness intact with new start speed |
| runner coin scoring (unchanged) | PASS | 0ms | collectCoin gating and score persistence |
| runner shield lifecycle: create/snapshot/absorb-once (new) | PASS | 0ms | shield true at create, snapshot mirrors, absorb true then false |
| runner shield lifecycle: collectShield gating + recharge (new) | PASS | 0ms | ready/crashed no-ops, flying collects, recharge consumed exactly once, restart restores |
| runner shield lifecycle: SPEED_START pin (new) | PASS | 0ms | SPEED_START 18, MAX 62, TAU 40, one-step closed form match |
| stream determinism (unchanged) | PASS | 5ms | same-seed 200-tick sequences identical, other seed diverges |
| stream passability (unchanged) | PASS | 21ms | <= 2 of 3 columns per row with coins present |
| stream first hazard (unchanged) | PASS | 2ms | min spawnDistance exactly 40 (coins/shields now 88 min / breather-only) |
| stream two-block discipline (unchanged) | PASS | 5ms | 0 violations; see failure analysis note on classification artifact |
| stream spacing (extended) | PASS | 1ms | 10.8 < 15 pin, minimum real gap exactly GAP_MIN (4 clamped gaps), max 37.03 <= 55, late > early |
| stream pool bound (unchanged) | PASS | 2ms | bound 36 derived from tuning, conservation 0 violations, coins rarer so headroom grew |
| stream despawn (unchanged) | PASS | 1ms | z <= 12 at every tick |
| stream reset (extended) | PASS | 1ms | scalars now include rowsSinceShield, pristine after reset, 50-tick replay identical |
| stream coin dressing (reworked) | PASS | 21ms | 921 unique coins over 10,000 ticks; dressed 307/724 eligible = 0.4240; min coin spawn 88 >= 52; 0 field violations (radius 1.1), 0 missing groups on dressed rows, 0 column violations, 0 orphans |
| stream boost discipline (updated radius) | PASS | 4ms | 15 boosts, buckets 2/4/2 all >= 1, min spacing 276.41 >= 120, radius now 1.1 |
| stream shield discipline (new) | PASS | 9ms | 24 shields over 15,000 ticks; row-gap min 12 / mean 50.43 / max 197; distance-gap min 446.36 / mean 1842.32 / max 7245.70; 0 hostile shares, 0 multi-pickup rows, counter identity matched, tuning pins 12/0.25 |
| stream record removal (unchanged) | PASS | 3ms | lifecycle and conservation |
| stream hostile classification (updated to 6) | PASS | 1ms | asteroid/satellite/debris true; coin/boost/shield false |
| collision suite (unchanged) | PASS | 5ms | 7/7 |
| score suite (unchanged) | PASS | 17ms | 7/7 |
| `npx vitest run` | PASS | 287ms | exit 0, 44/44 |
| `npx tsc --noEmit` | PASS | n/a | exit 0 |

### Failure Analysis (resolved and reported)

| Test | Root Cause | Suggested Fix |
|------|-----------|---------------|
| runner auto-start `distance > 1.2` (baseline FAIL) | Test-spec drift, not a production bug: with SPEED_START 18 the first right-endpoint step yields 18.055 * 0.05 = 0.903 < 1.2 | Fixed: floor replaced with the constant expression `T.SPEED_START * 0.05`, so future tuning changes track automatically |
| runner frame-rate `distance within 0.15%` (baseline FAIL) | Test-spec drift: the O(dt) right-endpoint term grew from 0.045*(33.19-25) = 0.368 of 293 (0.1256%) to 0.045*(27.73-18) = 0.438 of 230.7 (0.1894%), because the slower start shrinks the 10 s integral more than the term | Fixed: tolerance raised to 0.25% with the derivation in the comment, plus two new constant-driven checks against the analytic distance closed form (0.1 and 1.0 unit bands, measured 0.049/0.486); literal 290 horizons replaced with `SPEED_START * 10` |
| stream coin/boost `radius 1.4` (baseline FAIL, 2 tests) | Test-spec drift: PICKUP_RADIUS changed 1.4 -> 1.1 in round 2 | Fixed: mirrored test constant changed to 1.1 with an attribution comment; all three pickup kinds now assert it |
| stream coin dressing forward rule (would fail after the radius fix) | Presence is now probabilistic: COIN_DRESS_CHANCE 0.45 dresses ~45% of eligible rows, so "every eligible row has 3 coins" is false by design (307/724 dressed with seed 12345) | Fixed as specified: forward rule now applies only to dressed rows and is held exactly (3 leads, single free column, no hostile overlap); presence asserted as a fraction band [0.25, 0.65] over 500+ eligible rows with both dressed and undressed counts strictly positive; reverse no-orphan rule and the FIRST_HAZARD_DISTANCE + 12 gate retained (coin floor asserted at >= 52 is seed-pinned for seed 12345 where the first dressed row is 100; the structural guarantee for arbitrary seeds is the row gate, documented in-test) |
| PRODUCTION BUG: shield never survives a direct collision (EndlessRig.tsx, lines 207-214) | On a hostile hit `absorbHit(runner)` returns true and the run continues, but the isHostile branch never removes or skips the record (removeRecord exists only in the three collect branches at lines 217/220/223). The still-overlapping obstacle re-registers contact on the next frame, when the spent shield makes absorbHit return false and `crash(runner)` fires. Verified with a scratch replay of the rig frame loop against the real modules: "frame 0: hit -> absorbed" then "frame 1: hit -> CRASH" for the same obstacle id. The hull envelope spans ~7 units (nose entry z=-3.8 to hull exit z=3.2); clearing it in one frame needs dz >= 7, i.e. ~420 u/s at 60 fps, while max boosted speed is 99 u/s (dz <= 1.65), so EVERY direct collision still kills one frame after the shield absorbs | Not fixable from tests (component code, out of test surface). Suggested fix for backend-dev: on absorb success call `removeRecord(streamState, rec.id)` to mirror the collect branches (the shield visibly destroys the obstacle, shake already provided), or track a pass-through id for the rest of the overlap. Repro: fly straight into a column-0 asteroid holding a shield at any speed |
| Advisory (deliberately not asserted): absorbHit has no run-state gate | `collectShield` only collects while flying, but `absorbHit` spends/returns true from any state (ready or crashed) if a charge is held. EndlessRig only sweeps while flying (line 191), so this is unreachable today | Not asserted, so adding a `state === "flying"` gate later will not break the suite; reported for orchestrator decision |
| Advisory (test-design, not a defect): two-block test counts records, not hostiles | The two-block suite counts ids per spawnDistance, so a breather row carrying two pickups would read as a "two-block row". Correct production makes that impossible (boost/shield XOR, coin leads sit between the 15-unit row spacing), confirmed by the suite passing; it only surfaced when the XOR gate was deliberately removed, where it flagged alongside the shield suite | Optional hardening: filter `isHostile(o.kind)` when grouping in the two-block test; left unchanged because current production cannot produce the shape |

Mutation sanity: 9/9 seeded defects were caught by the updated tests; every mutation was restored byte-for-byte and SHA-256 verified (runner.ts and stream.ts match their pre-mutation hashes).

### Coverage Summary

44 cases across 4 suites, 44 PASS, 0 FAIL (up from 40 with 4 round-2 drift failures). New coverage: shield lifecycle (create/restart/snapshot, single-consumption absorb, flying-only collect, recharge), SPEED_START round-2 pin, breather-only shield dressing with 12-row cooldown verified through generated-row index mapping, one-pickup-per-breather-row XOR, rowsSinceShield/rowsSinceBoost increment-site and reset semantics, probabilistic coin dressing fraction band with exact per-dressed-row rules retained, GAP_MIN clamp absorption of the 10.8-unit slow-start gap, 6-kind isHostile classification, rowsSinceShield in reset scalars. Integrations: determinism, passability, first-hazard, two-block, spacing bounds, pool bound 36, despawn, reset, record removal, collision (7) and score (7) suites all re-run green with the round-2 production changes in place. Invariants exercised: speed <= SPEED_MAX and closed-form ramp with SPEED_START 18, distance closed form vs both step sizes, activeCount + free.length = POOL_CAPACITY, live <= 36, z <= DESPAWN_BEHIND, per-row columns <= 2, gaps within [15, 55] with clamp pin at 15, shield row cadence >= 12, dressed fraction in [0.25, 0.65], boost spacing >= 8 * GAP_MIN, score = floor(distance) + 10 * coins. One production bug reported (shield absorb re-hit, EndlessRig.tsx) and two advisories noted; no production module was modified by this phase, and this docs/tests.md section is appended only.

## 2026-12-01 - Phase 5.7 A1 stage tests

Test file only: `src/game/stages.test.ts` (new, 21 cases). No production module was modified; `src/game/stages.ts` SHA-256 `3493ade232e5e8600d18359c260c61b04c41bc3d550c077da4bedd5ebc239a3c` verified identical before and after the mutation run. Because `stages.ts` is untracked in git, the mutation harness kept its own pristine backup and SHA-verified the final restore.

Isolation approach: `stages.ts` holds module-level singleton state (`stageSingleton` + `lastRunT`), so every test calls `freshGame()` (`vi.resetModules()` + dynamic import of both `stages.ts` and `runner.ts`), the same pattern `score.test.ts` uses. Runner driving: real `createRunner()` runners with `r.distance` / `r.runT` set directly (stated approach) because `stepRunner`'s ramp cannot reach milestone distances exactly within a reasonable tick budget; `r.runT` advances alongside every `advanceStages` call so the `r.runT < lastRunT` restart guard behaves as in production.

### Tests Written

| Test Name | Type | What It Tests |
|-----------|------|---------------|
| catalog: 4 entries, pinned ids/milestones | unit | exactly 4 entries, ids [violet-drift, emerald-reach, ember-wastes, ice-hollow], milestones [0, 2500, 5500, 9000], STAGE_TRANSITION_S = 4 |
| catalog: milestones strictly increasing from 0 | unit | ms[0] === 0 and each milestone > previous |
| catalog: ids unique and non-empty | unit | Set size 4 |
| catalog: compositions in allowed set | unit | all in {spiral, ring, dustlane, twin}, all four used |
| catalog: palette hex integrity | unit | base/core/arm/starTint are strings matching ^#[0-9A-Fa-f]{6}$; clouds is an array of length 3 of hex strings |
| catalog: seeds distinct finite numbers | unit | typeof number, Number.isFinite, Set size 4 |
| stageIndexAt boundary mapping | unit | 0/2499 -> 0, 2500/5499 -> 1, 5500 -> 2, 9000/999999 -> 3 |
| stageIndexAt non-finite/negative (verified actual behavior) | unit | -1, -1e9, NaN, +Infinity, -Infinity all -> 0 (negative falls through to lower clamp; non-finite hits documented Number.isFinite guard, so +Infinity returns 0 not 3; advanceStages guards distance first so this is unreachable in production flow) |
| crossing 2500 starts transition | unit | fresh singleton is settled {0,0,4}, progress 0; crossing sets {index 1, prevIndex 0, transitionT 0} |
| settle after 4 s of dt (32 x 0.125) | unit | {index 1, prevIndex 1, transitionT 4}, stageProgress 0 when settled, current/previous both emerald-reach |
| float boundary 80 x 0.05 | unit | accumulates to transitionT 3.999999999999994 (< cap, still prevIndex 0, progress ~1); 81st tick settles to {1,1,4} progress 0 |
| forward-only guard | unit | lowering distance across 5499/2500/100/0 never regresses index from 2; lowering to 0 mid-crossfade keeps {index 3, prevIndex 2} ticking to completion at stage 3 |
| restart reset from mid-transition | unit | runner.restart(r) (runT -> 0, distance -> 0) then advanceStages -> settled {0,0,4}, progress 0, violet-drift |
| restart reset from later settled stage | unit | same reset from settled stage 3 |
| stageProgress 0 when settled | unit | fresh singleton and after a completed transition both return exactly 0 |
| stageProgress ramp in (0,1) | unit | 31 ticks of 0.125 after cross: every sample strictly in (0,1), strictly increasing, last sample 0.96875, transitionT 3.875, prevIndex still 0 |
| stageProgress clamp to 1 | unit | direct state write with prevIndex != index: transitionT == cap -> 1, cap+55 -> 1 (clamped), 0 -> 0 (white-box; advanceStages settles in the same call that reaches the cap, so progress 1 is unreachable in normal flow) |
| determinism | integration | identical scripted distance/dt sequence (162 steps: boundary approach, crossing, 2 s partial crossfade, re-cross while in flight, settle, forward-only dip, restart, multi-stage jump, 81-tick settle) from two fresh games yields byte-identical checkpoint trajectories; script sanity: all 4 stages visited, crossfades and restart observed, final checkpoint pinned |
| non-finite dt guard | unit | NaN, +/-Infinity, 0, -1 dt leave {index 1, prevIndex 0, transitionT 0.05} and progress 0.0125 unchanged; next valid tick resumes |
| non-finite distance guard | unit | NaN and Infinity distance leave state unchanged; restoring finite distance resumes the same in-flight transition |
| snapshot consumers | unit | currentStage/previousStage are reference-equal to STAGE_CATALOG[state index] across fresh state, every mid-crossfade and settled pair for milestones 2500/5500/9000; out-of-range indices clamp (index 99 -> ice-hollow, prevIndex -5 -> violet-drift), never undefined |

### Test Results

```
 RUN  v3.2.7 /Users/ajeet/Projects/Hackathons/launch-lab-3d
  ✓ src/game/collision.test.ts (7 tests)
  ✓ src/game/score.test.ts (7 tests)
  ✓ src/game/runner.test.ts (17 tests)
  ✓ src/game/stages.test.ts (21 tests)
  ✓ src/game/stream.test.ts (13 tests)
  Test Files  5 passed (5)
       Tests  65 passed (65)
npx vitest run exit 0
npx tsc --noEmit exit 0
```

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` | exit 0; "Test Files 5 passed (5), Tests 65 passed (65)" (44 baseline + 21 new) | HEAD 59742eb42c7cc214c120fbe7bb6e35f76c661bf1; stages.ts 3493ade232e5e8600d18359c260c61b04c41bc3d550c077da4bedd5ebc239a3c |
| Per-test listing | `npx vitest run src/game/stages.test.ts --reporter=verbose` | exit 0; 21 checkmarks, 0 failures; suite 43-56 ms | same as above |
| Type gate | `npx tsc --noEmit` | exit 0, no output (5 test files type-check under strict mode) | same as above |
| Invariant (sim cadence) | forward-only loop inside the transition suite: index asserted == 2 after distance lowered to 5499, 2500, 100, 0, plus mid-crossfade {index 3, prevIndex 2} preserved while distance 0 | 0 regressions; settled state {2,2,4} held after all four drops | stages.ts 3493ade232e5e |
| Invariant (progress bounds + monotonicity) | 31-tick ramp loop in the stageProgress suite | every sample in (0,1), strictly increasing, last = 0.96875 = 3.875/4 exactly | stages.ts 3493ade232e5e |
| Determinism invariant | two fresh `freshGame()` instances driven by the same 162-step script, checkpoints deep-compared | trajectories byte-identical; script visited all 4 stages, observed crossfades and a restart, final checkpoint exactly {3,3,4,progress 0,ice-hollow} | stages.ts 3493ade232e5e |
| Mutation sanity (backup + restore, SHA-verified) | 7 in-place mutations of stages.ts, targeted suite run each time, pristine backup restored | 7/7 CAUGHT: boundary `>=` -> `>` (12 failed), forward guard `>` -> `>=` (9 failed), restart condition removed (3 failed), settled short-circuit removed (6 failed), settle branch removed (6 failed), currentStage clamp removed (1 failed), palette hex -> "red" (1 failed); final stages.ts SHA matches pristine: true | production SHA identical after restore |

### Per-Test Results

| Test | Verdict | Duration | Notes |
|------|---------|----------|-------|
| catalog: 4 entries, pinned ids/milestones | PASS | 10 ms | [0,2500,5500,9000] exact, TRANSITION_S 4 |
| catalog: milestones strictly increasing from 0 | PASS | 1 ms | 4 comparisons |
| catalog: ids unique and non-empty | PASS | 1 ms | Set size 4 |
| catalog: compositions in allowed set | PASS | 0 ms | all four compositions used |
| catalog: palette hex integrity | PASS | 1 ms | 16 scalar colors + 12 clouds all match ^#[0-9A-Fa-f]{6}$ |
| catalog: seeds distinct finite numbers | PASS | 0 ms | seeds 0x51e71, 0xe3e9a1, 0xe8be1, 0x1ce801 distinct |
| stageIndexAt boundary mapping | PASS | 1 ms | all 8 boundary values as specified |
| stageIndexAt non-finite/negative | PASS | 0 ms | -1/-1e9/NaN/+Inf/-Inf all return 0, verified against production |
| crossing 2500 starts transition | PASS | 1 ms | {index 1, prevIndex 0, transitionT 0} exact |
| settle after 4 s of dt (32 x 0.125) | PASS | 1 ms | {1,1,4}, stageProgress 0 at settle (see spec conflict below) |
| float boundary 80 x 0.05 | PASS | 1 ms | transitionT 3.999999999999994 after 80 ticks, settle on tick 81 (spec's "80 x 0.05 settles" is off by one tick) |
| forward-only guard | PASS | 1 ms | 4 settled drops + 1 mid-crossfade drop, 0 index regressions |
| restart reset from mid-transition | PASS | 1 ms | {0,0,4}, progress 0, violet-drift |
| restart reset from later settled stage | PASS | 0 ms | reset from stage 3 to stage 0 |
| stageProgress 0 when settled | PASS | 1 ms | exact 0 both fresh and post-transition |
| stageProgress ramp in (0,1) | PASS | 1 ms | 31 samples strictly increasing in (0,1), last 0.96875 |
| stageProgress clamp to 1 | PASS | 0 ms | white-box: cap -> 1, cap+55 -> 1, 0 -> 0 |
| determinism | PASS | 1 ms | 162-step script, two fresh games, identical trajectories |
| non-finite dt guard | PASS | 0 ms | 5 invalid dt values leave state byte-identical, next valid tick resumes |
| non-finite distance guard | PASS | 0 ms | NaN/Infinity distance no-op, finite restore resumes |
| snapshot consumers | PASS | 1 ms | reference identity at every stage and crossfade pair; clamps for index 99 / prevIndex -5 |
| `npx vitest run` | PASS | 337 ms | exit 0, 65/65 |
| `npx tsc --noEmit` | PASS | n/a | exit 0 |

### Spec vs Production Findings (reported, no production change made)

| # | Finding | Root Cause | Classification |
|---|---------|-----------|----------------|
| 1 | Task spec said "advancing 4s of dt (e.g. 80 x 0.05) settles"; actual production needs **81 ticks** of 0.05 | IEEE-754 accumulation: 80 additions of 0.05 sum to 3.999999999999994, which is < STAGE_TRANSITION_S (4), so `transitionT += dtS` never reaches the cap until the 81st tick. With 0.125 steps (32 x 0.125) the sum is exact and settles precisely at 4 s | Numeric edge, not a production bug: the transition completes one 0.05 s tick late at 20 Hz frame pacing (4.05 s vs 4.00 s wall time), imperceptible in the crossfade. Test asserts actual behavior (3.999999999999994 after 80 ticks, settle on 81) plus the exact-sum path at 0.125 |
| 2 | Task spec required "settles (prevIndex === index === 1, **stageProgress 1**)"; actual `stageProgress()` returns **0** when settled | `stageProgress` short-circuits to 0 whenever `prevIndex === index` (documented: "0 while settled"), and `advanceStages` sets `prevIndex = index` in the same call that clamps `transitionT` to the cap, so progress 1 is transiently unobservable through the public API | Spec contradiction: requirement 3's "stageProgress 1" conflicts with requirement 5's "0 when settled". Production implements requirement 5. Test asserts `transitionT === STAGE_TRANSITION_S` (the completion signal) + `stageProgress() === 0` at settle, and covers "exactly 1 at/after STAGE_TRANSITION_S" via white-box state write (the documented clamp) |
| 3 | `stageIndexAt(+Infinity)` returns 0, not 3 | The `Number.isFinite` guard runs before the milestone scan, so +Infinity never reaches the scan | Documented behavior ("Non-finite input returns 0"), unreachable from `advanceStages` (guards non-finite distance first). Asserted as-is |
| 4 | Advisory (deliberately not asserted): `lastRunT` transiently poisoned by a NaN `r.runT` | `advanceStages` guards `dtS` and `r.distance` for finiteness but not `r.runT`; `lastRunT = r.runT` would store NaN, and `runT < NaN` is always false, so a restart landing in exactly that window would miss its one reset (recovered on the next call since `lastRunT` is overwritten with a finite runT) | Unreachable in production: `stepRunner` runs before `advanceStages` in EndlessRig and self-heals non-finite runs via `runIsFinite` -> `restart`, so `runT` is always finite when `advanceStages` sees it. Not asserted, so a future finiteness guard on `r.runT` will not break the suite; reported for orchestrator decision |

### Coverage Summary

21 new cases in 1 suite, 21 PASS, 0 FAIL; full suite now 65 cases across 5 suites, 65 PASS, 0 FAIL (up from 44). Coverage of the 8 required areas: catalog integrity (count, monotonic milestones from 0, unique ids, composition set, palette hex with 3-array clouds, distinct seeds); stageIndexAt (all boundary values plus negative/NaN/Infinity actual behavior); advanceStages transitions (cross, settle, forward-only guard under manual distance reduction, float boundary documented); restart reset (mid-transition and later-stage); stageProgress (settled 0, ramp in (0,1), clamp to 1); determinism (two fresh games, identical trajectories); non-finite guards (dt and distance); snapshot consumers (index-matched catalog entries, never undefined, out-of-range clamping). Integrations: the four prior suites (runner 17, stream 13, collision 7, score 7) re-run green unchanged; no prior tests were modified. Invariants exercised: forward-only stage index, progress in [0,1] with monotonic ramp, transitionT clamped to STAGE_TRANSITION_S, restart reset to settled stage 0, stage state determinism. Mutation sanity 7/7 with production SHA verified identical after restore. This section is appended only; the sole file added by this phase is `src/game/stages.test.ts`.

Advisory follow-up (2026-12-01): added `expect(stages.STAGE_ACCENTS).toHaveLength(stages.STAGE_CATALOG.length)` to the catalog integrity suite so an index-alignment drift between STAGE_ACCENTS and STAGE_CATALOG (previously prose-only) fails the test instead of throwing a TypeError in useFrame; `npx vitest run` exit 0 (65/65), `npx tsc --noEmit` exit 0.

## 2026-12-01 - Phase 5.7 C run-stats tests

Source SHA: HEAD 7b2924a0f6cb3846fdbde8ee8010c10d7e07b4b0; run-stats.ts 02fde3f5beeabd2b54265c2fe6941a5f8a4f4ad4 (untracked); run-stats.test.ts 9e22470f7d9a44f5fdd8686f8ef7eca1c5b66206 (new)

### Tests Written

| Test Name | Type | What It Tests |
|-----------|------|---------------|
| lifecycle: lastRun() null before any run | unit | Fresh module reports no completed run |
| lifecycle: beginRun + sampleRun accumulate timeS, exact endRun fields | unit | timeS sums accepted dt, report has exactly the 8 RunStats keys, hostileKindsSeen sorted, endedAt is a valid ISO instant |
| lifecycle: second endRun returns null (idempotent) | unit | endRun is single-shot, lastRun keeps the first report |
| lifecycle: beginRun resets accumulators | unit | Second run starts at timeS 0.25 with empty kindsSeen and shieldsUsed 0 despite prior run's 2 s / 1 kind / 2 absorbs |
| lifecycle: lastRun persists through next beginRun | unit | Old report (by reference and by field) survives the next beginRun, replaced only by the next endRun |
| bounds: hostile at exact reach boundaries recorded | unit | z -120 and x +/-20 (the inclusive limits) count; sorted kinds observed |
| bounds: obstacles outside reach ignored | unit | z -150, z -121, x +/-21, z +150 never recorded |
| bounds: collectibles never recorded | unit | coin / boost / shield inside the window leave kindsSeen empty |
| bounds: live prefix, hostile at index 3 with count 2 missed | unit | Only slots [0, count) examined |
| bounds: hostile inside prefix recorded | unit | Positive control: index 1 seen with count 2 |
| bounds: count > array length clamps to length | unit | count 99 on a 2-entry array still records index 1 |
| bounds: stale slot beyond count ignored | unit | Hostile parked at index 2 with count 2 not seen (simulated pooled leftover) |
| bounds: non-finite count examines zero slots | unit | NaN / +Inf / -Inf count all skip the loop; a later finite count still records |
| dt guard: inactive module leaves no trace | unit | sampleRun before beginRun leaves timeS 0 and no kinds in the following run; endRun returns null while inactive |
| dt guard: NaN / 0 / -1 dt ignored | unit | timeS is exactly 0.5 after three invalid steps plus one 0.5 step; invalid calls never reach the obstacle loop |
| noteShieldAbsorb: counts only while active | unit | Pre-begin absorbs ignored, in-run absorbs counted (2) |
| noteShieldAbsorb: ignores post-endRun calls, resets via beginRun | unit | Absorb after endRun not counted in the next run |
| endRun clamps: NaN and Infinity primitives | unit | distance / coins / galaxyIndex all 0, JSON.stringify contains neither "NaN" nor "Infinity", corrupted report still formats cleanly |
| formatRunReport: header line | unit | First line exactly "Starfarer run report" |
| formatRunReport: exact score line math | unit | "Score: 3421 + 270 = 3691" for distance 3421, coins 27 (and same line for 3421.9 / 27.5 after flooring) |
| formatRunReport: galaxy names from STAGE_CATALOG | unit | Indices 0 / 2 / 3 match catalog names (pinned: Violet Drift, Ember Wastes, Ice Hollow); index 99 clamps to Ice Hollow; NaN falls back to Violet Drift |
| formatRunReport: hazards none vs list | unit | "Hazards seen: none" for empty, joined list otherwise |
| formatRunReport: singular charge vs plural charges | unit | 1 -> "1 charge used" (no "charges" substring), 0 and 3 -> "charges"; "spent" vs "held at end" |
| formatRunReport: time 1 decimal | unit | 12.34 -> "12.3 s", 5 -> "5.0 s", 12.36 -> "12.4 s" |
| formatRunReport: no NaN in output | unit | All five numeric fields NaN: no "NaN" anywhere, every line falls back to 0 |

### Test Results

```
$ npx vitest run
 ✓ src/game/collision.test.ts (7 tests) 2ms
 ✓ src/game/score.test.ts (7 tests) 15ms
 ✓ src/game/runner.test.ts (17 tests) 11ms
 ✓ src/game/stages.test.ts (21 tests) 44ms
 ✓ src/game/run-stats.test.ts (25 tests) 60ms
 ✓ src/game/stream.test.ts (13 tests) 98ms

 Test Files  6 passed (6)
      Tests  90 passed (90)
   Duration  395ms

npx vitest run exit 0
npx tsc --noEmit exit 0
```

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` | exit 0; "Test Files 6 passed (6), Tests 90 passed (90)" (65 baseline + 25 new) | HEAD 7b2924a0f6cb3846fdbde8ee8010c10d7e07b4b0; run-stats.ts 02fde3f5beeabd2b54265c2fe6941a5f8a4f4ad4 |
| Per-test listing | `npx vitest run src/game/run-stats.test.ts --reporter=verbose` | exit 0; 25 checkmarks, 0 failures; suite 288 ms, tests 37 ms | same as above |
| Type gate | `npx tsc --noEmit` | exit 0, no output (6 test files type-check under strict mode) | same as above |
| Invariant (run clock) | exact-fields lifecycle test plus dt-guard test: two 0.5 s samples sum to exactly 1, then 0.25 s restart, then NaN/0/-1 steps leave 0.5 | timeS equals the sum of accepted positive finite dtS only; 0 regressions | run-stats.ts 02fde3f5bee |
| Invariant (sampling window + dedup) | boundary suite: z -120 / x +/-20 recorded, z -121 / z -150 / x +/-21 / z +150 ignored, one hostile re-sampled across two calls yields one entry, kindsSeen never exceeds the 3 hostile kinds | hostile set is a deduplicated subset of {asteroid, debris, satellite} bounded by reach and by HOSTILE_KIND_LIMIT | run-stats.ts 02fde3f5bee |
| Invariant (report integrity) | clamp suite: JSON.stringify of NaN-input and Infinity-input reports contains no "NaN" / "Infinity"; formatRunReport over all-NaN fields prints no "NaN" | every published report is JSON-clean and console-clean regardless of corrupt primitives | run-stats.ts 02fde3f5bee |

### Per-Test Results

| Test | Verdict | Duration | Notes |
|------|---------|----------|-------|
| lifecycle: lastRun() null before any run | PASS | 18 ms | null on fresh module |
| lifecycle: accumulate timeS + exact fields | PASS | 2 ms | timeS 1 exact; 8 keys sorted; hostileKindsSeen ["asteroid","debris","satellite"]; ISO endedAt |
| lifecycle: second endRun returns null | PASS | 2 ms | idempotent; lastRun keeps first report by reference |
| lifecycle: beginRun resets accumulators | PASS | 1 ms | second run: timeS 0.25, kinds [], shields 0 |
| lifecycle: lastRun persists through beginRun | PASS | 1 ms | old report by reference until next endRun, then replaced |
| bounds: exact reach boundaries recorded | PASS | 1 ms | z -120 and x +/-20 inclusive limits honored |
| bounds: outside reach ignored | PASS | 1 ms | z -150 / -121 / +150, x +/-21 all skipped |
| bounds: collectibles never recorded | PASS | 1 ms | coin / boost / shield inside window |
| bounds: count 2 misses hostile at index 3 | PASS | 1 ms | 5-entry array, prefix only |
| bounds: hostile inside prefix recorded | PASS | 1 ms | positive control, index 1 |
| bounds: oversized count clamps to length | PASS | 1 ms | count 99 on 2-entry array |
| bounds: stale slot at index 2 ignored | PASS | 1 ms | count 2, hostile parked at index 2 |
| bounds: non-finite count examines zero | PASS | 1 ms | NaN / +Inf / -Inf skipped, finite count recovers |
| dt guard: inactive sampleRun leaves no trace | PASS | 1 ms | endRun null while inactive; fresh run timeS 0, kinds [] |
| dt guard: NaN / 0 / -1 ignored | PASS | 1 ms | timeS exactly 0.5 after one valid step |
| noteShieldAbsorb: counts only while active | PASS | 1 ms | 2 in-run absorbs counted, pre-begin ignored |
| noteShieldAbsorb: post-endRun ignored, beginRun resets | PASS | 0 ms | next run reports 0 |
| endRun clamps: NaN + Infinity primitives | PASS | 1 ms | all fields 0; JSON clean of "NaN" and "Infinity" |
| formatRunReport: header line | PASS | 1 ms | first line exact |
| formatRunReport: exact score line | PASS | 1 ms | "3421 + 270 = 3691" exact; fractional variant same line |
| formatRunReport: galaxy names | PASS | 1 ms | catalog-derived for 0/2/3; 99 clamps to Ice Hollow; NaN falls back |
| formatRunReport: hazards none vs list | PASS | 1 ms | "none" and joined list |
| formatRunReport: charge wording | PASS | 1 ms | singular at 1, plural at 0/3, spent vs held at end |
| formatRunReport: time 1 decimal | PASS | 1 ms | 12.3 / 5.0 / 12.4 s |
| formatRunReport: no NaN output | PASS | 1 ms | all-NaN stats print zeros |
| `npx vitest run` | PASS | 395 ms | exit 0, 90/90 |
| `npx tsc --noEmit` | PASS | n/a | exit 0 |

### Findings (reported, no production change made)

| # | Finding | Root Cause | Classification |
|---|---------|-----------|----------------|
| 1 | `sampleRun`'s inactive guard (`if (!active ...) return`) is not directly observable through the public API: `beginRun` resets `timeS` and `kindsSeen` anyway, so pre-begin or post-end sampling cannot surface in any later report | State reset overlaps with the guard | Coverage limitation, not a bug: the test locks the observable contract (endRun returns null while inactive; a fresh run starts at timeS 0 with no kinds). The guard still matters for the no-trace guarantee if `beginRun` were ever changed to not clear state |
| 2 | Fractional `count` is not floored: `Math.min(Math.max(count, 0), obstacles.length)` with count 2.5 would examine slot 2 (loop condition `i < 2.5`) | Clamp uses min/max only, no `Math.floor` | Unreachable in production: `activeCount` in stream.ts only ever changes by `++` / `--`, so it is always an integer. Test asserts the reachable integer behavior (count 99 clamps to length); fractional behavior deliberately not asserted so a future `Math.floor` cannot break the suite |
| 3 | `endRun` stores `galaxyIndex` through `safeNumber` without flooring, so a corrupt fractional input (e.g. 1.7) would persist in the stored report | `safeNumber` preserves finite values as-is | Unreachable in production: EndlessRig passes `getStageState().index`, always an integer; the only consumer (`formatRunReport` via StarfarerApp) truncates through `galaxyNameFor`. Advisory only |

No production bugs found; all 25 new tests pass and no production module was modified.

### Coverage Summary

25 new cases in 1 suite, 25 PASS, 0 FAIL; full suite now 90 cases across 6 suites, 90 PASS, 0 FAIL (up from 65, exceeding the expected 65 + N where N = 25). Coverage of the 7 required areas: lifecycle (null before, accumulation, exact 8-field report, idempotent endRun, beginRun reset, lastRun persistence across a second beginRun); sampling bounds (inclusive reach boundaries on z and x, far-obstacle rejection at z -150 and beyond, collectible exclusion, live-prefix count bound both directions, stale-slot exclusion, non-finite count, oversized count clamping); dt guards (inactive module and NaN/0/-1 steps); noteShieldAbsorb (active-window counting and beginRun reset); endRun clamps (NaN and Infinity primitives, JSON.stringify clean); formatRunReport (header, exact score-line math 3421 + 270 = 3691, STAGE_CATALOG galaxy names for indices 0/2/3 plus clamp and fallback, "none" hazards, singular/plural charge wording, one-decimal time, NaN-free output). Integrations: the five prior suites (runner 17, stream 13, collision 7, score 7, stages 21) re-run green unchanged; no prior tests were modified. Isolation follows the established `vi.resetModules()` + dynamic import pattern (freshRun), so the run-stats singleton never leaks between tests. Invariants exercised: run clock equals the sum of accepted positive finite dtS; hostile kinds are a deduplicated 3-element-max set bounded by the reach window; every published report is JSON-clean regardless of corrupt primitives. This section is appended only; the sole file added by this phase is `src/game/run-stats.test.ts`.

## 2026-12-01 - Playtest round 3: Test Report

Playtest round 3 production changes under test: RUNNER_TUNING now pins HP_MAX 3, IFRAMES_S 1.2, SLOWMO_FACTOR 0.45 and SLOWMO_DURATION_S 3.5 while BOOST_FACTOR and BOOST_DURATION_S are gone; the Runner carries hp, iFramesS and slowmoRemainingS while boostRemainingS is gone; new exports applySlowmo, collectRepair (false at full hull) and applyHit ("iframe" | "damaged" | "dead"); the stream breather chain is slow-mo (cooldown 8, chance 0.35) XOR shield (12, 0.25) XOR repair (10, 0.25, only when r.hp < HP_MAX) with rowsSinceSlowmo and rowsSinceRepair replacing rowsSinceBoost; stage milestones moved from 0/2500/5500/9000 to 0/1200/3200/6000; ObstacleKind grew to 7 kinds. Test files only: `src/game/runner.test.ts` (17 -> 22 cases), `src/game/stream.test.ts` (13 -> 15), `src/game/stages.test.ts` (21, boundary values re-pinned), `src/game/run-stats.test.ts` (25, "boost" kind references swapped). No production module was touched by testing.

Source SHAs at test time: HEAD 367795a77ecabba9ecb977a247dda3f525ff2c1c (round-3 changes uncommitted); runner.ts e8edf1a18238adcef62a35d2158c964300c38fbd, stream.ts f029b835950da0a18dbce5355426cb63517c6811, stages.ts a4a3f0afc8e87538ed774f4efaa7e05420304587, types.ts ed06b9a78d09c7ea5d3c3752f4c4c3857eb2564b. Test SHAs: runner.test.ts b4abd0e2d0d8454ea91672acdadfc3cc05072d7d, stream.test.ts d32bc8e4944a7b39d9991c4a4f6f57d439f4c711, stages.test.ts 506999a985c1c51c4ea2df8cfde8dd9b3ca758d8, run-stats.test.ts f67ebf92b7dddb9d0353ca1ef403ecd381780260.

Gate results: `npx vitest run` exit 0 (97/97); `npx tsc --noEmit` exit 0. Baseline before updates: `npx vitest run` exit 1 (7 failed, 83 passed of 90) and `npx tsc --noEmit` exit 1 (20 type errors, every one of them in test files).

### Tests Written and Updated

| Test Name | Type | What It Tests |
|-----------|------|---------------|
| runner slow motion ratio (replaces boost ratio) | unit | two runners stepped in lockstep: post-decrement ratio of distance sums equals SLOWMO_FACTOR 0.45 within 1e-6 over the 70-step window, slowed runner trails the plain one, clock reaches ~0 inside the window and exactly 0 one step later, after which increments match the plain runner |
| runner slow-mo clock (new) | unit | applySlowmo refills to SLOWMO_DURATION_S 3.5, never stacks additively, refills from a partial clock back to full, ticks down by dt per step, clamps at exactly 0, and no-ops in ready and crashed states; snapshotOf mirrors the clock |
| runner hull and i-frames: create/snapshot (new) | unit | createRunner starts hp = HP_MAX 3 with both clocks at 0; snapshotOf mirrors hp, iFramesS and slowmoRemainingS |
| runner hull and i-frames: applyHit chain (new) | unit | 3 -> 2 -> 1 -> dead on the third unshielded hit; repeat hits inside the window return "iframe" without touching hp or the clock; iFramesS decrements in stepRunner (1.2 -> 1.15 after one 0.05 s step), clamps at exactly 0, and each real hit grants a fresh 1.2 s; restart restores HP_MAX and clears both clocks |
| runner collectRepair (new) | unit | +1 while flying and damaged (1 -> 2 -> 3), false with no change at full hull, false in ready and false in crashed, restart lands ready at full hull with collect refused |
| runner round-3 tuning pins (new) | unit | HP_MAX 3, IFRAMES_S 1.2, SLOWMO_FACTOR 0.45 (strictly in (0,1)), SLOWMO_DURATION_S 3.5; Object.keys proves BOOST_FACTOR, BOOST_DURATION_S and boostRemainingS are gone while hp, iFramesS and slowmoRemainingS exist on both the runner and the snapshot |
| runner restart (extended) | unit | now also spends a slow-mo clock and drains hp to 1 before restart; asserts RUN_FIELDS zeroed (iFramesS and slowmoRemainingS included, hp excluded by design), shield restored, and hp restored to HP_MAX |
| stream slow-mo discipline (renamed from boost) | invariant | 5000-tick run: kind "slowmo" only on breather rows, fields radius 1.1 / (0,0) / spin 0 / spawn >= 40, >= 8-row cooldown (>= 120 units apart), >= 10 cells appear, every complete 3000-unit bucket late in the run holds >= 1 (measured 2, 4, 2) |
| stream repair discipline: full hull (new) | invariant | 15,000 ticks at hp = HP_MAX: exactly 0 repair records while slow-mo (42) and shields (24) keep spawning, rowsSinceRepair keeps climbing (1249) with nothing to reset it |
| stream repair discipline: damaged hull (new) | invariant | hp forced to 2 via applyHit: repairs appear (21 measured) on breather rows only, row-index gaps >= REPAIR_COOLDOWN_ROWS 10 and distance gaps >= 150 units, repair fields radius 1.1 at (0,0) spin 0, one pickup per breather row across the whole slow-mo/shield/repair chain, rowsSinceShield / rowsSinceSlowmo / rowsSinceRepair counter identities all match |
| stream shield discipline (updated) | invariant | boost references replaced with slow-mo; adds the full-hull repair assertion (0 repairs while hp = HP_MAX) and extends the one-pickup XOR to all three pickup kinds; counter cadence now checks rowsSinceSlowmo and rowsSinceShield |
| stream pool bound (re-derived) | invariant | worst case re-derived as 7 live rows x 5 records = 35 (a breather row contributes at most 1 pickup, which is <= 5, so round 2's +1 boost slack is unnecessary); bound constant updated 36 -> 35 with the derivation in the comment; observed max live 18 |
| stream reset scalars (updated) | invariant | streamScalars now tracks rowsSinceSlowmo, rowsSinceShield and rowsSinceRepair (rowsSinceBoost removed) |
| stream isHostile (updated) | unit | table now covers all 7 kinds: asteroid/satellite/debris true; coin/shield/slowmo/repair false |
| stages boundaries (re-pinned) | unit | catalog pins [0, 1200, 3200, 6000]; stageIndexAt checked at 0/1199/1200/3199/3200/5999/6000/999999; every transition, restart, stageProgress, non-finite guard and snapshot-consumer test re-based from 2500/5500/9000 onto 1200/3200/6000; determinism script checkpoints updated (1199/1200 approach, 3200 re-cross, 6000 multi-stage jump) with the same final checkpoint {3,3,4, ice-hollow} |
| run-stats collectible kinds (updated) | unit | "boost" replaced by "slowmo"; the never-recorded suite now samples all four collect kinds (coin, slowmo, shield, repair) with count 4 |

### Test Results

```
 RUN  v3.2.7 /Users/ajeet/Projects/Hackathons/launch-lab-3d
 ✓ src/game/collision.test.ts (7 tests) 3ms
 ✓ src/game/score.test.ts (7 tests) 21ms
 ✓ src/game/runner.test.ts (22 tests) 38ms
 ✓ src/game/stages.test.ts (21 tests) 72ms
 ✓ src/game/run-stats.test.ts (25 tests) 91ms
 ✓ src/game/stream.test.ts (15 tests) 111ms

 Test Files  6 passed (6)
      Tests  97 passed (97)
   Duration  456ms

npx vitest run exit 0
npx tsc --noEmit exit 0 (empty output)
```

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| Full suite | `npx vitest run` | exit 0; "Test Files 6 passed (6), Tests 97 passed (97)" (baseline before updates: exit 1, 7 failed / 83 passed of 90 across 6 files) | HEAD 367795a77eca; runner.ts e8edf1a18238, stream.ts f029b835950d, stages.ts a4a3f0afc8e8 |
| Per-test listing | `npx vitest run --reporter=verbose` | exit 0; 97 checkmarks, 0 failures; slow-mo ratio 1 ms, hull/i-frame chain 0 ms, repair damaged-hull suite 9 ms | same as above |
| Type gate | `npx tsc --noEmit` | exit 0, no output (6 test files type-check under strict mode; baseline had 20 errors, all in test files) | same as above |
| Invariant (slow-mo physics) | two-runner lockstep inside the slow-mo ratio test | sum of distance increments over the 70-step window: slowed/plain = 0.45 within 1e-6; slowed runner trails; clock exactly 0 one step past the window; post-window increments match the plain runner to 1e-9 | runner.ts e8edf1a18238 |
| Invariant (hull/i-frame lifecycle) | applyHit chain test plus restart restore | 3 -> 2 -> 1 -> dead, "iframe" absorbs repeats without extending the clock, iFramesS 1.15 after one 0.05 s step then exactly 0 after expiry, every real hit grants a fresh 1.2 s, restart restores HP_MAX 3 and clears both clocks | runner.ts e8edf1a18238 |
| Invariant (repair gate) | two 15,000-tick stream runs, hp = 3 vs hp = 2 (seed 12345, dt 0.05) | 0 repairs at full hull vs 21 repairs at hp 2; min repair row gap 10 = REPAIR_COOLDOWN_ROWS, min distance gap 370.66 >= 150; rowsSinceRepair 1249 (never reset) vs 109 | stream.ts f029b835950d |
| Invariant (conservation + pool) | free-list loop `activeCount + free.length === POOL_CAPACITY` inside the pool-bounds test over 10,000 ticks | 0 conservation violations, 0 cap violations, max live 18 <= derived bound 35 (round-2 bound was 36) | stream.ts f029b835950d |
| Invariant (one pickup per breather) | pickup grouping in the shield and repair suites over 15,000 ticks each | 0 rows carrying two pickups across slow-mo, shield and repair; 0 pickup rows carrying hostiles | stream.ts f029b835950d |
| Invariant (stage determinism) | same scripted distance/dt sequence from two fresh modules | byte-identical state trajectories, indices {0,1,2,3} all visited, restart observed, final checkpoint {index 3, prevIndex 3, transitionT 4, ice-hollow} | stages.ts a4a3f0afc8e8 |
| Invariant (coin dressing unchanged) | dressed fraction over eligible hostile rows >= 52, 10,000 ticks, seed 12345 | 307/724 = 0.4240, identical to the round-2 pin (the repair leg short-circuits its RNG draw on a full hull, so the full-hull draw sequence is unchanged) | stream.ts f029b835950d |
| Scratch probes (deleted after capture) | temporary `src/game/zz-round3-probe*.test.ts` driving 5,000 / 10,000 / 15,000-tick runs and printing cadence JSON; files removed before the final run | captured every cadence number in the table below; `git status` shows no probe files left | probes not committed |

### Per-Test Results

| Test | Verdict | Duration | Notes |
|------|---------|----------|-------|
| runner auto-start | PASS | 1 ms | unchanged |
| runner speed ramp closed form @50s | PASS | 1 ms | unchanged |
| runner strict < SPEED_MAX @1000s | PASS | 1 ms | unchanged |
| runner frame-rate independence | PASS | 0 ms | unchanged |
| runner corridor/steering/bank (3) | PASS | 2 ms | unchanged |
| runner slow motion ratio (updated from boost) | PASS | 1 ms | ratio 0.45 within 1e-6, 70-step window, clock exact 0 one step later |
| runner slow-mo clock (new) | PASS | 1 ms | refill/no-stack/gating/clamp semantics |
| runner crash freeze | PASS | 0 ms | unchanged |
| runner restart (extended) | PASS | 0 ms | now also restores HP_MAX and clears both clocks |
| runner invalid dt | PASS | 0 ms | unchanged |
| runner 10,000 mixed steps (updated) | PASS | 4 ms | applySlowmo every 500 steps; asserts slowmo bounds, iFramesS >= 0, hp = HP_MAX |
| runner non-finite reset | PASS | 0 ms | unchanged |
| runner coin scoring | PASS | 0 ms | unchanged |
| runner shield lifecycle (3) | PASS | 0 ms | unchanged, still green with round-3 tuning |
| runner hull: create/snapshot (new) | PASS | 0 ms | hp 3, both clocks 0, snapshot mirrors |
| runner hull: applyHit chain (new) | PASS | 0 ms | 3->2->1->dead, iframe absorption, fresh 1.2 s, restart restore |
| runner repair: collectRepair (new) | PASS | 0 ms | +1 damaged, false at full, false ready/crashed |
| runner round-3 tuning pins (new) | PASS | 1 ms | new constants pinned, removed constants proven absent |
| stages catalog integrity (6) | PASS | 24 ms | milestone pin now [0, 1200, 3200, 6000] |
| stages stageIndexAt: boundary map (updated) | PASS | 2 ms | 0/1199/1200/3199/3200/5999/6000/999999 all correct |
| stages stageIndexAt: non-finite | PASS | 3 ms | unchanged |
| stages advanceStages transitions (4, updated) | PASS | 5 ms | crossing/settle/float-boundary re-based on 1200; never-regress walk re-based on 3200 with the stage-3 jump at 6000 |
| stages restart reset (2, updated) | PASS | 3 ms | mid-transition restart from 1200, later-stage restart from 6000 |
| stages stageProgress (3, updated) | PASS | 6 ms | settled/ramp/clamp tests re-based on 1200 |
| stages determinism (updated script) | PASS | 3 ms | 1199/1200/3200/6000 checkpoints, final {3,3,4,ice-hollow} |
| stages non-finite guards (2, updated) | PASS | 5 ms | re-based on 1200 |
| stages snapshot consumers (updated) | PASS | 2 ms | milestone walk [1200, 3200, 6000], farthest-galaxy clamp to Ice Hollow intact |
| run-stats lifecycle (5) | PASS | 28 ms | unchanged |
| run-stats sampling bounds (8, 2 updated) | PASS | 22 ms | collectible suites now use coin/slowmo/shield/repair |
| run-stats dt guards (2) | PASS | 4 ms | unchanged |
| run-stats noteShieldAbsorb (2) | PASS | 6 ms | unchanged |
| run-stats endRun clamps | PASS | 2 ms | unchanged |
| run-stats formatRunReport (7) | PASS | 17 ms | unchanged; farthest-galaxy "Ice Hollow" still correct with the new milestones |
| stream determinism | PASS | 5 ms | unchanged |
| stream passability | PASS | 18 ms | unchanged |
| stream first hazard | PASS | 1 ms | unchanged |
| stream two-block discipline | PASS | 3 ms | unchanged |
| stream spacing | PASS | 1 ms | unchanged |
| stream pool bounds (re-derived) | PASS | 1 ms | bound 35, conservation 0 violations, observed max 18 |
| stream despawn | PASS | 1 ms | unchanged |
| stream reset (updated scalars) | PASS | 0 ms | rowsSinceSlowmo/Shield/Repair pristine after reset |
| stream coin dressing | PASS | 16 ms | 307/724 = 0.4240 in band, 0 field/col/orphan violations |
| stream slow-mo discipline (renamed) | PASS | 2 ms | 15 cells, buckets 2/4/2, min spacing 276.41 >= 120 |
| stream shield discipline (updated) | PASS | 8 ms | 24 shields, 42 slow-mo, 0 repairs at full hull, 0 multi-pickup rows, both counter identities matched |
| stream repair: full hull (new) | PASS | 2 ms | 0 repairs, 42 slow-mo, 24 shields, rowsSinceRepair 1249, distance 44741 |
| stream repair: damaged hull (new) | PASS | 9 ms | 21 repairs, min row gap 10, min distance gap 370.66, XOR holds, all three counter identities matched, hp stays 2 |
| stream record removal | PASS | 1 ms | unchanged |
| stream hostile classification (7 kinds) | PASS | 0 ms | 3 hostile true, 4 collectibles false |
| collision suite | PASS | 3 ms | 7/7 unchanged |
| score suite | PASS | 21 ms | 7/7 unchanged |
| `npx vitest run` | PASS | 456 ms | exit 0, 97/97 |
| `npx tsc --noEmit` | PASS | n/a | exit 0 |

### Failure Analysis (baseline drift, all resolved in test files)

| Test | Root Cause | Suggested Fix |
|------|-----------|---------------|
| runner boost ratio, runner restart, runner 10,000 mixed steps (3 baseline FAILs) | Test drift, not a production bug: the tests imported and called `applyBoost`, which no longer exists, and read `boostRemainingS` / `T.BOOST_DURATION_S` / `T.BOOST_FACTOR`, all removed in round 3 | Fixed: boost ratio replaced with the slow-mo ratio test (0.45x over the same two-runner pattern), restart and mixed-step tests now use applySlowmo and the slow-mo/i-frame/hp fields; RUN_FIELDS swapped boostRemainingS for iFramesS and slowmoRemainingS |
| stages catalog pin (baseline FAIL) | Test drift: milestones changed from 0/2500/5500/9000 to 0/1200/3200/6000 | Fixed: pin updated and every boundary-dependent value re-based (stageIndexAt, transitions, restarts, stageProgress, determinism script, guards, snapshot walk) |
| stages stageIndexAt(2499) (baseline FAIL) | Test drift: 2499 >= 1200 now maps to index 1, so the old approach-side expectation was wrong under the new catalog | Fixed: boundary cases rewritten as 0/1199/1200/3199/3200/5999/6000/999999 |
| stream boost discipline (baseline FAIL) | Test drift: no "boost" kind exists, so zero records matched and the suite could never see a pickup | Fixed: suite renamed and re-pointed at kind "slowmo" with the mirrored SLOWMO_COOLDOWN_ROWS = 8 constant; all cadence numbers re-measured |
| stream shield discipline (baseline FAIL) | Same drift: the suite asserted >= 10 boosts as a sanity check on the shared breather chain | Fixed: replaced with slow-mo counts, plus the new full-hull repair assertion and the three-way XOR grouping |
| tsc --noEmit (baseline exit 1, 20 errors) | 14 errors in runner.test.ts (applyBoost export, boostRemainingS, BOOST_* tuning keys), 6 in stream.test.ts (rowsSinceBoost, "boost" comparisons, "boost" ObstacleKind), 2 in run-stats.test.ts ("boost" is not an ObstacleKind) | Fixed: all references replaced with slow-mo/repair equivalents; negative assertions now lock the absence of the removed constants |

### Production Findings (reported only; no production file was modified)

| # | Finding | Root Cause | Classification |
|---|---------|-----------|----------------|
| 1 | `src/game/director-data.ts` is stale in five places after round 3: line 13 and line 53 still say "Galaxies change at 2,500, 5,500 and 9,000" (now 1,200 / 3,200 / 6,000); lines 13, 23, 43 and 73 still describe the removed "green cube boost 1.6x for 4 seconds"; lines 13 and 23 still say hostiles are fatal on contact (now 3 hull points with 1.2 s i-frames); line 106 mission step still says "Reach the Ember Wastes at distance 5500" (Ember Wastes is now at 3200) | Director knowledge answers and the mission card were not re-synced when the tuning changed | PRODUCTION BUG (content drift, user-visible): the Flight Director will answer with wrong milestones, a pickup that no longer exists, and a wrong mission target. Suggested fix for backend-dev: rewrite those five strings against RUNNER_TUNING and STAGE_CATALOG. Matches hardening-backlog HB-004 (docs drift); occurrences should be incremented by the orchestrator |
| 2 | `src/game/stream.ts` header contract (lines 3 to 6) still claims "the same seed plus the same scripted distance sequence always yields the same obstacle records", but the repair leg short-circuits its `nextRandom` draw when `r.hp >= HP_MAX`, so identical seed and distances with different hull state now diverge | Determinism contract not updated when the hp-gated repair roll was added | Advisory (documentation drift, also HB-004 shaped): either the header should list r.hp as part of the script, or the repair roll should be drawn unconditionally and gated after it. Tests deliberately control hp, so the suite is unaffected |
| 3 | `applyHit` has no run-state gate: it decrements hp and starts i-frames from ready or crashed states, unlike applySlowmo and collectRepair which require flying | `applyHit` was written without the state check the other round-3 exports carry | Advisory only: EndlessRig calls it exclusively inside `if (runner.state === "flying")`, so it is unreachable today. The tests deliberately drive it while flying, so adding a gate later will not break the suite |
| 4 | Round-2's reported production bug (shield absorb re-hit one frame later, EndlessRig.tsx) is FIXED in this phase's working tree: the absorb branch now calls `removeRecord(streamState, rec.id)` (EndlessRig.tsx line 239) | Fixed by the round-3 production pass | Resolved; noted so the round-2 finding can be closed. Not covered by the vitest surface (component code), so the fix rests on review evidence only |

### Observed Cadence Numbers (long runs, seed 12345, dt 0.05, scratch probes)

| Run | Ticks | Distance | Repairs | Repair min row gap | Repair min distance gap | Repairs per 3000-unit bucket | Slow-mo cells | Shields | Max live |
|-----|-------|----------|---------|--------------------|-------------------------|-------------------------------|---------------|---------|----------|
| Full hull (hp 3) | 15,000 | 44,741 | 0 | n/a | n/a | 0 in all 13 buckets | 42 | 24 | 18 |
| Damaged hull (hp 2 via applyHit) | 15,000 | 44,744 | 21 | 10 | 370.66 | [3,2,2,1,0,0,0,2,0,1,3,3,1] plus 3 before distance 3000 | 44 | 22 | 20 |
| Full hull (suite length) | 5,000 | 13,744 | 0 | n/a | n/a | n/a | 15 (buckets 2, 4, 2; min spacing 276.41) | 6 | 18 |
| Full hull (pool/coin suite length) | 10,000 | 29,241 | 0 | n/a | n/a | n/a | 25 (buckets 2,4,2,2,3,3,1,1) | 14 | 18 |

Notes on the numbers: repairs never appear on a full hull (rowsSinceRepair ends at 1249 with zero resets); on a damaged hull the cooldown floor of exactly 10 rows is hit, while per-bucket counts dip to 0 because the 0.25 placement chance plus XOR ordering (repair rolls last) does not guarantee one repair per 3000 units, so the suite asserts cadence floors and the cooldown identity instead of a per-bucket minimum. Counter identities measured: rowsSinceRepair 109, rowsSinceShield 17, rowsSinceSlowmo 15 at the end of the damaged run, each equal to captured rows since that kind's last placement.

### Coverage Summary

97 cases across 6 suites, 97 PASS, 0 FAIL (up from 90 with 7 round-3 drift failures; expected "40+ prior minus removed plus new" is exceeded). New coverage: slow-mo distance ratio, refill/countdown/gating clock semantics, hull points 3 -> 2 -> 1 -> dead with i-frame absorption and fresh-clock rules, collectRepair gating, round-3 tuning pins with removed-constant absence proofs, stream repair discipline in both hull states, three-way breather XOR, 7-kind isHostile, re-derived pool bound 35, and every stage boundary at 1200/3200/6000 including the determinism script and the farthest-galaxy clamp. Integrations: all prior suites (collision 7, score 7, run-stats 25, stages 21, stream 15, runner 22) re-run green together; no prior test was deleted, only re-pinned, and the phase integrates with the round-2 shield suite and the 5.7 stage/run-stats suites unchanged in count. Invariants exercised: 0.45x slow-mo distance ratio, hp/i-frame lifecycle with restart restore, repair gate 0 vs 21, activeCount + free.length = POOL_CAPACITY, live <= 35, one pickup per breather row, counter identities for all three breather cooldowns, stage determinism trail equality, dressed fraction 0.4240 in [0.25, 0.65]. One production content bug reported (director-data.ts) plus two advisories and one resolved prior finding; no production module was modified by this phase, and this docs/tests.md section is appended only.

Post-review pin (2026-12-01): `src/game/runner.test.ts` grew 22 -> 23 cases with "lethal hit grants i-frames that freeze while crashed", pinning the accepted fresh 1.2 s i-frame grant on the killing blow, the frozen iFramesS across 50 crashed frames (stepRunner early return), and restart zeroing it; gates re-run green (`npx vitest run` exit 0, 98/98; `npx tsc --noEmit` exit 0).

## 2026-12-02 - Round 6: Test Report

Source SHA: d73f202d6ca10d3277871095351f1d39fb33f734 (HEAD at the round-6 review, wave uncommitted). Gate numbers below are the orchestrator's captured results from 2026-12-02; tests were not re-run for this entry.

Round 6 was the 8-galaxy expansion, backdrop quality, UI rework and 36-file deletion wave. Gate run 2026-12-02, all green.

| Test | Verdict | Notes |
|------|---------|-------|
| `npx tsc --noEmit` | PASS | exit 0 |
| `npx vitest run` | PASS | exit 0, 6 files, 99/99 (collision 7, score 7, runner 23, stages 21, run-stats 26, stream 15) |
| `npm run build` | PASS | exit 0; routes: `/` static, `/api/mcp` dynamic, `/icon.svg` |
| `npm run smoke` | PASS | 12/12 (server 200, 8 tools, 5 honesty declarations, mission planning retained, verify_kernel allPassed=true) |

### Round 6 Changes

| Area | Change |
|------|--------|
| Stage catalog | STAGE_CATALOG grew from 4 to 8 entries with milestones 0, 1200, 3200, 4800, 6000, 9500, 14000, 20000 |
| Stage accents | STAGE_ACCENTS index alignment with STAGE_CATALOG is now pinned by stages.test.ts |
| Backdrop | 4096x2048 textures with anisotropy 16 and id-keyed stage photos |
| Stage photos | re-exported at 4096x2048 |
| Pause menu | WASD and arrow navigation with modulo wrap |
| Title screen | single start line and trimmed footer |
| Run stats | TOP SPEED run-stat added to the run report and HUD |
| Deletion wave | 36 files deleted and the MCP inventory honesty rewrite |

### Coverage Notes

Coverage additions for this round: stages.test.ts's stageIndexAt boundary walk now covers all 16 boundary points of the 8-milestone catalog (0/1199/1200/3199/3200/4799/4800/5999/6000/9499/9500/13999/14000/19999/20000/999999); the catalog integrity suite pins 8 entries and the pinned 8-name list (Violet Drift, Emerald Reach, Ember Wastes, Amber Shroud, Ice Hollow, Rose Cascade, Silver Veil, Event Horizon) and keeps STAGE_ACCENTS length equal to STAGE_CATALOG length. run-stats.test.ts grew 25 -> 26 cases: the galaxy name test pins Amber Shroud at index 3 and Event Horizon at index 7 (also the out-of-range clamp target, with the non-finite fallback intact), and the new topSpeed suite records the peak during sampleRun and resets it on beginRun. Suite totals: collision 7, score 7, runner 23, stages 21, run-stats 26, stream 15 across 6 files, 99/99. Earlier sections in this file keep their historical 4-stage pins as append-only records; the current catalog pins live in src/game/stages.test.ts.

### Findings

Round-6 review (docs/reviews.md) passed 8 of 8 checks with 3 Low doc-drift findings, all routed to fixes: a stale comment at src/game/types.ts:2 referencing the deleted src/lib/scale.ts, a stale comment at src/scene/SolarSystemCanvas.tsx:48 referencing the deleted StarfarerApp.tsx (now VoidChaserApp.tsx), and this file missing a round-6 section (closed by appending this entry). The review also marked HB-004 occurrence +1 for the orchestrator to apply. No test failures and no production defects in the gate run.

## 2026-12-02 - Phase: ship-select and audio tests

Test files only: `src/game/ship-select.test.ts` (new, 12 cases) and `src/game/audio.test.ts` (new, 16 cases). No production module was modified; source SHAs verified: ship-select.ts fac2721c13d492515354a22b65233e85f6e315836ee84b6ac10a1427630ec410, audio.ts c91636a37c6778b6b3006ff048faf5b0b01e5d904851526c181ce25c28b9462a.

Isolation follows the established score.test.ts pattern: `vi.resetModules()` + dynamic import per test (freshShip/freshAudio), an in-memory Storage stub with call recording, `vi.stubGlobal` for the browser globals and `vi.unstubAllGlobals()` in afterEach. One environment difference from score.test.ts mattered: score.ts only typeof-checks localStorage, but ship-select.ts and audio.ts guard hydrate/persist on BOTH `window` and `localStorage`, so both globals are stubbed (window as a bare object on the pure state paths). startMusic() was TESTED, not skipped: Audio, window and document are stubbed with listener recording, which is enough to prove idempotent binding, gesture retry and visibility pause/resume.

### Tests Written

| Test Name | Type | What It Tests |
|-----------|------|---------------|
| ship: fleet pin | unit | SHIP_FLEET has 7 entries with ids frog/redpanda/flamingo/bee/liz/liz-2/xwing in order, DEFAULT_SHIP_ID "frog" |
| ship: empty-storage default | unit | getSelectedShip returns the frog entry (=== SHIP_FLEET[0]) and hydrate reads voidchaser:ship |
| ship: corrupt stored id | unit | stored "nope" (not in fleet) falls back to the default, storage not rewritten |
| ship: valid persistence round trip | unit | setSelectedShip("xwing") writes exactly [["voidchaser:ship","xwing"]], getSelectedShip === SHIP_FLEET[6], fresh module re-hydrates it |
| ship: unknown id ignored | unit | setSelectedShip("bogus") leaves selection at frog and storage untouched (0 writes) |
| ship: re-select no-op | unit | setSelectedShip on the current id writes nothing |
| ship: snapshot stable reference | unit | shipSnapshot Object.is-stable across calls and reference-equal to getSelectedShip |
| ship: snapshot fleet identity | unit | shipSnapshot === SHIP_FLEET[i] before and after a change (never a copy) |
| ship: cycle forward wrap | unit | cycleShip(1) from xwing wraps to frog (=== SHIP_FLEET[0]) and persists |
| ship: cycle backward wrap | unit | cycleShip(-1) from frog wraps to xwing (=== SHIP_FLEET[6]) and persists |
| ship: full walk | unit | 7 forward cycles visit all 7 ids in order, land back on frog, storage ends "frog" |
| ship: subscribeShip | unit | listener fires on change, not on a same-id re-select, unsubscribe stops it while selection still moves |
| music: defaults | unit | musicSnapshot {volume 0.55, muted false} on empty storage, hydrate reads voidchaser:music |
| music: hydrate valid | unit | persisted {volume 0.8, muted true} adopted on first access |
| music: hydrate clamp | unit | persisted volume 2 clamps to 1 on hydrate |
| music: clamp up | unit | setMusicVolume(2) -> 1, JSON {"volume":1,"muted":false} written under voidchaser:music |
| music: clamp down | unit | setMusicVolume(-1) -> 0, persisted JSON matches exactly |
| music: non-finite guard | unit | NaN, +Infinity, -Infinity ignored: same snapshot reference, 0 writes |
| music: equal-value no-op | unit | setMusicVolume(0.55) keeps the reference and writes nothing |
| music: volume round trip | unit | setMusicVolume(0.8), fresh module re-hydrates 0.8 |
| music: mute flip + persist | unit | toggle flips muted true then false, persisted JSON mirrors each flip |
| music: mute reference semantics | unit | reference stable between changes, new object on each flip |
| music: malformed JSON | unit | "{oops", "0.55", "null", "" each fall back to defaults with 0 writes |
| music: wrong-shape | unit | string volume/muted, missing muted, array, 1e999 volume each fall back to defaults with 0 writes |
| music: subscribeMusic | unit | fires on volume and mute changes, not on no-op re-set, unsubscribe stops it while state still moves |
| startMusic: idempotent bind | unit | two calls: one visibilitychange listener, one Audio element (loop true, volume 0.55), play attempted per call, no gesture pair when autoplay succeeds |
| startMusic: gesture retry | unit | two blocked calls bind exactly one pointerdown/keydown pair; a successful gesture unbinds both and leaves nothing bound |
| startMusic: visibility | unit | hide pauses once, show resumes only when it was playing (playCalls +1, pauseCalls stays 1) |

### Test Results

```
 $ npx vitest run src/game/ship-select.test.ts src/game/audio.test.ts
 ✓ src/game/ship-select.test.ts (12 tests) 10ms
 ✓ src/game/audio.test.ts (16 tests) 20ms

 Test Files  2 passed (2)
      Tests  28 passed (28)

 $ npx vitest run   (full suite, integration)
 ✓ src/game/collision.test.ts (7 tests)
 ✓ src/game/score.test.ts (7 tests)
 ✓ src/game/runner.test.ts (23 tests)
 ✓ src/game/ship-select.test.ts (12 tests)
 ✓ src/game/audio.test.ts (16 tests)
 ✓ src/game/stages.test.ts (21 tests)
 ✓ src/game/run-stats.test.ts (26 tests)
 ✓ src/game/stream.test.ts (15 tests)

 Test Files  8 passed (8)
      Tests  127 passed (127)
   Duration  347ms

 npx tsc --noEmit exit 0
```

### Evidence Artifacts

| Artifact Type | Command / Capture Method | Result Summary | Source SHA |
|---------------|--------------------------|----------------|------------|
| New suites | `npx vitest run src/game/ship-select.test.ts src/game/audio.test.ts` | exit 0; "Test Files 2 passed (2), Tests 28 passed (28)" | ship-select.ts fac2721c13d4, audio.ts c91636a37c67 |
| Full suite integration | `npx vitest run` | exit 0; "Test Files 8 passed (8), Tests 127 passed (127)" (99 baseline + 28 new) | HEAD d73f202d6ca1; same source SHAs |
| Per-test listing | `npx vitest run src/game/ship-select.test.ts src/game/audio.test.ts --reporter=verbose` | exit 0; 28 checkmarks, 0 failures; suites 10 ms / 20 ms | same as above |
| Type gate | `npx tsc --noEmit` | exit 0, no output (8 test files type-check under strict mode) | same as above |
| Invariant (snapshot identity) | reference-stability suites: Object.is across repeated reads plus `=== SHIP_FLEET[i]` / stable MusicState object | 0 reference violations; a new object appears only on an actual change (ship selection, mute flip) | ship-select.ts fac2721c, audio.ts c91636a3 |
| Invariant (persistence round trip) | setSelectedShip/setMusicVolume writes followed by a fresh-module re-import | persisted id re-hydrated as xwing; persisted volume 0.8 re-hydrated; corrupt payloads never written back | same as above |
| Invariant (wraparound) | seven-cycle walk test | order frog, redpanda, flamingo, bee, liz, liz-2, xwing, frog; 7 unique ids; storage ends "frog" | ship-select.ts fac2721c |

### Per-Test Results

| Test | Verdict | Duration | Notes |
|------|---------|----------|-------|
| ship: fleet pin | PASS | 6 ms | 7 ids in contract order, DEFAULT_SHIP_ID "frog" |
| ship: empty-storage default | PASS | 1 ms | frog entry, === SHIP_FLEET[0], storage key read |
| ship: corrupt stored id | PASS | 0 ms | "nope" rejected, no write-back |
| ship: valid persistence round trip | PASS | 1 ms | exact setItem call, === SHIP_FLEET[6], fresh-module reload |
| ship: unknown id ignored | PASS | 0 ms | "bogus": default kept, 0 writes |
| ship: re-select no-op | PASS | 0 ms | current id: 0 writes |
| ship: snapshot stable reference | PASS | 0 ms | Object.is true, === getSelectedShip result |
| ship: snapshot fleet identity | PASS | 0 ms | === SHIP_FLEET[0] then === SHIP_FLEET[3] |
| ship: cycle forward wrap | PASS | 1 ms | xwing -> frog, persisted |
| ship: cycle backward wrap | PASS | 0 ms | frog -> xwing, persisted |
| ship: full walk | PASS | 0 ms | 8-entry order array, 7 unique, storage "frog" |
| ship: subscribeShip | PASS | 0 ms | 1, 1, 1 calls across change / no-op / post-unsubscribe |
| music: defaults | PASS | 5 ms | {0.55, false}, storage key read |
| music: hydrate valid | PASS | 0 ms | {0.8, true} adopted |
| music: hydrate clamp | PASS | 0 ms | stored 2 -> 1 |
| music: clamp up | PASS | 1 ms | 2 -> 1, JSON {"volume":1,"muted":false} |
| music: clamp down | PASS | 0 ms | -1 -> 0, exact persisted JSON |
| music: non-finite guard | PASS | 0 ms | NaN/+Inf/-Inf: same reference, 0 writes |
| music: equal-value no-op | PASS | 0 ms | same reference, 0 writes |
| music: volume round trip | PASS | 1 ms | fresh module re-hydrates 0.8 |
| music: mute flip + persist | PASS | 0 ms | both flips persisted correctly |
| music: mute reference semantics | PASS | 0 ms | stable, then new object, then stable |
| music: malformed JSON | PASS | 1 ms | 4 payloads -> defaults, 0 writes |
| music: wrong-shape | PASS | 2 ms | 5 payloads -> defaults, 0 writes |
| music: subscribeMusic | PASS | 0 ms | 1, 1, 2, 2 calls across change / no-op / flip / post-unsubscribe |
| startMusic: idempotent bind | PASS | 2 ms | 1 visibilitychange, 1 element, volume 0.55, loop true, 0 gesture listeners |
| startMusic: gesture retry | PASS | 4 ms | 1+1 pair after two blocked starts; unbind pair ["pointerdown","keydown"] on success |
| startMusic: visibility | PASS | 2 ms | pause 1, resume playCalls +1, pauseCalls stays 1 |
| `npx vitest run` (full) | PASS | 347 ms | exit 0, 127/127 |
| `npx tsc --noEmit` | PASS | n/a | exit 0 |

### Contract vs Source Findings (reported, no production change made)

| # | Finding | Real source behavior | Classification |
|---|---------|----------------------|----------------|
| 1 | ship-select.ts and audio.ts guard hydrate/persist on BOTH `typeof window === "undefined"` and `typeof localStorage === "undefined"`, unlike score.ts which only checks localStorage | window must be stubbed too, or every storage assertion silently sees defaults in the node environment | Environment adaptation: both globals stubbed; documented in the test headers |
| 2 | setSelectedShip is a no-op when the id equals the current selection (no persist, no emit), beyond the contract's "unknown ids ignored" | equal-id re-select writes nothing | Real behavior, added as its own test so a future emit-on-noop change is visible |
| 3 | setMusicVolume is a no-op when the clamped value equals the current volume (no persist, no emit) | equal-volume re-set keeps the snapshot reference | Real behavior, added as its own test |
| 4 | audio hydrate also clamps a persisted out-of-range volume into 0..1 | stored volume 2 hydrates as 1 | Real behavior, extra coverage beyond the corrupt-storage contract |
| 5 | ship-select stores a plain string id (confirmed: no JSON.parse anywhere in hydrate) | corruption = any string not in SHIP_FLEET | Matches the contract note; tests use "nope" |
| 6 | startMusic() is testable in the node environment after all | Audio/window/document stubs with listener recording exercise the real code path | startMusic TESTED, not skipped: idempotent visibility bind, singleton element, gesture-pair bind/unbind, visibility pause/resume |

### Coverage Summary

28 new cases in 2 suites, 28 PASS, 0 FAIL; full suite now 127 cases across 8 suites, 127 PASS, 0 FAIL (up from 99). Coverage of the required areas: ship-select defaults (empty storage, corrupt id), setSelectedShip persistence (exact key and value, unknown-id rejection, round trip), shipSnapshot reference stability (Object.is and fleet-entry identity), cycleShip wraparound in both directions plus a full seven-cycle walk with persistence, subscribeShip/unsubscribe, musicSnapshot defaults (0.55/false), setMusicVolume clamping (2 -> 1, -1 -> 0), non-finite rejection, JSON persistence under voidchaser:music, toggleMusicMute flip with reference stability across changes, corrupt storage (4 malformed JSON + 5 wrong-shape payloads), subscribeMusic/unsubscribe, and startMusic idempotency (visibility bound once, one element, gesture pair bound at most once then unbound on success, visibility pause/resume). Isolation is per-test via vi.resetModules + dynamic import, so both files are order-independent; the full-suite run confirms no interference with the six prior suites. Invariants exercised: snapshot reference identity (changes only on real changes), persistence round trip through a fresh module instance, wraparound order over the 7-entry fleet, and listener bind/unbind symmetry. No production module was modified; this section is appended only.

## 2026-12-09 - Phase 11.2/11.3: leaderboard storage tests

Three test files cover the Blob leaderboard backend. `src/lib/leaderboard-store.test.ts` holds 32 tests (normalization, `applySubmission` ranking semantics, file-mode round trips) with a hermetic `vi.mock` of the blob transport forcing `blobConfigured` false, so the default suite never touches the network. `src/lib/leaderboard-blob.test.ts` holds 7 tests: 3 always-on `blobConfigured` semantics (unset, set, lazy env reads) and 4 real-store CAS round-trip tests inside `describe.skipIf(!blobConfigured())` (missing blob reads as null, create plus read-back with a non-empty etag, CAS commit on a matching etag, stale etag rejected with storage unchanged). `src/lib/leaderboard-store-blob.test.ts` holds 7 `vi.mock` tests pinning the CAS submit loop (create and update happy paths, one conflict retry, `saved: false` after 3 exhausted attempts with zero further writes, non-qualifying entries skip the write, read and write failures propagate as `LeaderboardUnavailableError`).

Suite totals: 13 test files, 181 passed, 4 skipped without credentials (the real-store tests; the real-store path stays unverified until Phase 11.4 provisions a real `BLOB_READ_WRITE_TOKEN`). Gates all green: `npx tsc --noEmit`, `npm run build`, `npx vitest run`, `npm run smoke`.
