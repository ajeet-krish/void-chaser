# Starfarer Reviews

Last updated: 2026-11-25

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
