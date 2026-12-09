# Decisions

Last updated: 2026-12-01

Append only. One entry per locked decision for Starfarer.

## D-001, 2026-11-25: Full grand tour with assisted Newtonian flight and arcade warp

Context: the goal is a solar system tour a visitor can fly in minutes.
Decision: free flight across the solar system, assisted Newtonian rocket flight, arcade warp for interplanetary travel.
Rationale: the kernel stays honest and tested, assist and warp make orbital flight playable.
Trade-offs: warp distorts travel time and the assist hides raw orbital mechanics, both are labeled in get_honesty.

## D-002, 2026-11-25: Replace the simulator UI entirely rather than add a mode

Context: the repo shipped a simulator UI with dials, scrubber and verdict panel.
Decision: the simulator UI is replaced wholesale, Starfarer is the app with no mode switch.
Rationale: two parallel UIs double maintenance and confuse judges.
Trade-offs: preset and verdict flows are retired, reuse happens at kernel, scale, MCP and texture layers.

## D-003, 2026-11-25: Pre generated agent 366 answers with provenance and a live deep link

Context: no SANTAI_API_TOKEN exists, live chat burns credits, and ask_agent is agent facing rather than a public web API.
Decision: Santai content is pre generated answers from agent 366 grounded in base 835, baked into committed TypeScript, each with provenance and a deep link to https://hub.sant.ai/agents/366. No runtime agent calls.
Rationale: zero runtime credits, offline safety, deterministic demo, live agent still reachable on demand.
Trade-offs: content is static and refresh needs a rebuild, acceptable for a judged demo.

## D-004, 2026-11-25: Solar System Scope textures bundled locally with automatic credits

Context: Solar System Scope CC BY 4.0 covers every body, its host sends no CORS headers, and 8k textures are too heavy.
Decision: the 2k set is downloaded into public/textures and driven by a manifest, credits are generated from the manifest.
Rationale: no runtime CDN risk, deterministic payload, attribution enforced by construction.
Trade-offs: the repo grows by about 6 MB, 8k is not shipped.

## D-005, 2026-11-25: Pinned CelesTrak TLE snapshot by default

Context: CelesTrak returns 403 on a second download per group inside a 2 hour window.
Decision: the default catalog is a pinned TLE snapshot committed to public/data, with an optional cached proxy as a future refresh path.
Rationale: the demo works offline and behind shared NAT.
Trade-offs: catalog positions can lag wall clock, the snapshot epoch is declared in get_honesty.

## D-006, 2026-11-25: Deploy the final build to Santai codebase 843

Context: codebase 843 is the deployed Launch Lab 3D app target with an existing live URL.
Decision: the final Starfarer build deploys to codebase 843, replacing the current build.
Rationale: one live URL keeps the sharing story simple.
Trade-offs: the old simulator demo is replaced at that URL and survives in version history.

## D-007, 2026-12-01: Endless runner pivot

Context: one week to submission and free flight across the system reads as boring travel.
Decision: arcade kinematic forward flight replaces free flight as the only mode; the old free-flight code is retained unlinked per user decision; pickups share the obstacle pool; a single mainRunner singleton owns run state; the honesty panel is extended with endless declarations rather than rewritten.
Rationale: the genre needs deterministic fair generation and instant restarts, the RK4 kernel fights a straight corridor, and portfolio honesty is preserved through verify_kernel plus the declarations.
Trade-offs: real kilometer meaning is dropped for corridor units declared as UNITS_PER_KM, no mode toggle ships, and ghost, upgrade and slingshot features are cut.

## D-008, 2026-12-09: Leaderboard storage on Vercel Blob with ETag compare-and-set

Context: the Global Top 10 shipped with file storage. An Upstash Redis backend with Lua compare-and-set was implemented and reviewed but never committed or deployed, and the host decision moved to Vercel Blob before anything landed, so D-008 is the Blob decision and the Redis design is recorded here as superseded pre-merge work.
Decision: one JSON blob at `void-chaser/leaderboard-v1-{env}.json`, one per deployment environment so previews write to their own pathname. Writes are true ETag compare-and-set via `put` `ifMatch` (the installed @vercel/blob 2.9.0 exposes conditional writes, confirmed at install time, which upgraded the approved write-then-verify fallback to real CAS); reads use `get` with `useCache: false`; `BLOB_READ_WRITE_TOKEN` presence means Blob only and its absence the file fallback; up to 3 write attempts with exhaustion returning `saved: false` honestly; a storage outage maps to HTTP 503 with a generic message and the MCP `get_leaderboard` payload degrades to source unavailable.
Rationale: Blob is native to the primary host, so there is no second vendor; the payload shape is unchanged, so the seed tool and parsers carry over; true compare-and-set eliminates the false-saved window for every write after the first.
Trade-offs: the create path (first-ever write) has no precondition, so a concurrent first-write pair can lose one entry (accepted, blast radius verified limited); no read caching (trivial at this size); 4 deferred review Lows: error logging HB-042, writeGlobalLeaderboard guard HB-043, skip-guarded real-store tests HB-044, and the FileStorePaths seam.
