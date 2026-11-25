# Research Findings

Last updated: 2026-11-25

## 2026-11-25 - Space travel game domain research (photo textures, SGP4 satellites, debris, procedural planets, performance, Sant.ai)

Scope: domain knowledge and data sources needed to build a No Man's Sky style space travel demo in the browser on top of the existing Next.js + React Three Fiber + three.js + Rust/WASM stack in this repo.

Verified live on 2026-11-25 by direct HTTP probes (status, content type, byte size, CORS headers) and by reading the repo and the Santai Hub assets. Anything not marked measured is from documentation and is flagged.

---

### Q1. Real photo textures for sphere maps

#### Key findings

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| three.js example planet textures are CORS clean, small, and already used by this repo | measured: `https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg` returns 200, image/jpeg, 512606 bytes, `access-control-allow-origin: *` | High | Drop in replacement for the current procedural canvas texture in `src/scene/Earth.tsx` |
| Same files are mirrored on jsDelivr and raw.githubusercontent with `*` CORS | measured: `https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/textures/planets/earth_atmos_2048.jpg` 200, 512606 bytes, ACAO `*` | High | Use jsDelivr with a pinned tag `@r170` so the texture never changes under you |
| Full three.js planets folder inventory (r170) | GitHub contents API: earth_atmos_2048.jpg 512606, earth_day_4096.jpg 473093, earth_night_4096.jpg 267061, earth_lights_2048.png 734910, earth_specular_2048.jpg 223421, earth_normal_2048.jpg 336774, earth_clouds_1024.png 260222, earth_bump_roughness_clouds_4096.jpg 1508389, moon_1024.jpg 238093 | High | Gives day, night, clouds, normal, specular, bump in one place for Earth and Moon |
| Solar System Scope is the best single source for a full planet set (Mercury through Neptune, Sun, stars, Saturn rings) | https://www.solarsystemscope.com/textures/ | High | Covers every body the demo needs |
| Solar System Scope direct download works but has no CORS header, so three.js `TextureLoader` (which sets `crossOrigin = 'anonymous'` by default in three r170, verified in `node_modules/three/src/loaders/Loader.js` line 9) will fail in the browser | measured: GET `https://www.solarsystemscope.com/textures/download/2k_mars.jpg` returned 200 image/jpeg 750547 bytes but no `access-control-allow-origin` | High | Either download at build time into `public/textures/`, or proxy through a Next.js route |
| Wikimedia Commons mirrors the Solar System Scope set with `*` CORS and identical CC BY 4.0 license | measured: `https://upload.wikimedia.org/wikipedia/commons/4/46/Solarsystemscope_texture_2k_mars.jpg` 200 image/jpeg ACAO `*` | High | Best runtime source for the full set, no build step |
| NASA Visible Earth image host (`eoimages.gsfc.nasa.gov`) timed out from this environment | measured: all probes to eoimages.gsfc.nasa.gov raised `operation timed out` | Medium | Do not depend on it at runtime; mirror the file or use Commons |
| NASA SVS asset URLs are reachable but return `access-control-allow-origin: https://tempo.multiverse.music`, which is not your origin | measured: `https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg` 200 image/jpeg but wrong ACAO | High | Mirror into `public/textures/` if you want NASA SVS Moon/Mars maps |
| NASA GIBS WMTS tiles are CORS clean and work as a tile source | measured: `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/03/03/04.jpeg` 200 image/jpeg ACAO `*` | Medium | Only worth it if you want a true tiled Earth; needs a tile loader and cache |
| USGS Astrogeology and Map-a-Planet 2 hold public domain Moon, Mars, Venus, Jupiter global mosaics but require interactive selection, no stable single direct URL verified here | https://astrogeology.usgs.gov/search, https://pdsmaps.wr.usgs.gov | Medium | Good source for a curated one time download, not for runtime |
| ESA media URLs vary per asset and no CORS header was verified | measured: one guessed esa.int URL returned 404 with no ACAO | Low | Treat ESA as attribution only unless a specific file is verified |

#### Concrete endpoints (measured unless noted)

CORS clean at runtime, three.js r170 examples:

```
https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg        512606 B  2048x1024
https://threejs.org/examples/textures/planets/earth_day_4096.jpg          473093 B  4096x2048
https://threejs.org/examples/textures/planets/earth_night_4096.jpg        267061 B  4096x2048
https://threejs.org/examples/textures/planets/earth_lights_2048.png       734910 B  2048x1024
https://threejs.org/examples/textures/planets/earth_specular_2048.jpg     223421 B  2048x1024
https://threejs.org/examples/textures/planets/earth_normal_2048.jpg       336774 B  2048x1024
https://threejs.org/examples/textures/planets/earth_clouds_1024.png       260222 B  1024x512
https://threejs.org/examples/textures/planets/earth_bump_roughness_clouds_4096.jpg  1508389 B
https://threejs.org/examples/textures/planets/moon_1024.jpg               238093 B  1024x512
https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/textures/planets/<file>
https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/textures/planets/<file>
```

License: the three.js repository is MIT. The planet images inside it are NASA derived imagery, which is public domain in the United States. Attribute NASA anyway, it costs nothing.

CORS clean, full solar system, CC BY 4.0, mirror on Wikimedia Commons:

```
https://upload.wikimedia.org/wikipedia/commons/c/c3/Solarsystemscope_texture_2k_earth_daymap.jpg     2048x1024   463087 B
https://upload.wikimedia.org/wikipedia/commons/2/2f/Solarsystemscope_texture_2k_earth_nightmap.jpg   2048x1024   255287 B
https://upload.wikimedia.org/wikipedia/commons/e/ed/Solarsystemscope_texture_2k_earth_clouds.jpg     2048x1024
https://upload.wikimedia.org/wikipedia/commons/2/26/Solarsystemscope_texture_2k_moon.jpg             2048x1024
https://upload.wikimedia.org/wikipedia/commons/4/46/Solarsystemscope_texture_2k_mars.jpg             2048x1024   750547 B
https://upload.wikimedia.org/wikipedia/commons/b/be/Solarsystemscope_texture_2k_jupiter.jpg          2048x1024
https://upload.wikimedia.org/wikipedia/commons/e/ea/Solarsystemscope_texture_2k_saturn.jpg           2048x1024
https://upload.wikimedia.org/wikipedia/commons/7/7d/Solarsystemscope_texture_2k_saturn_ring_alpha.png 2048x125
https://upload.wikimedia.org/wikipedia/commons/6/63/Solarsystemscope_texture_2k_venus_atmosphere.jpg 2048x1024
https://upload.wikimedia.org/wikipedia/commons/4/40/Solarsystemscope_texture_2k_venus_surface.jpg     2048x1024
https://upload.wikimedia.org/wikipedia/commons/9/92/Solarsystemscope_texture_2k_mercury.jpg          2048x1024
https://upload.wikimedia.org/wikipedia/commons/9/95/Solarsystemscope_texture_2k_uranus.jpg           2048x1024
https://upload.wikimedia.org/wikipedia/commons/1/1e/Solarsystemscope_texture_2k_neptune.jpg          2048x1024
https://upload.wikimedia.org/wikipedia/commons/c/cb/Solarsystemscope_texture_2k_sun.jpg              2048x1024
https://upload.wikimedia.org/wikipedia/commons/6/6a/Solarsystemscope_texture_2k_stars.jpg            2048x1024
https://upload.wikimedia.org/wikipedia/commons/0/0e/Solarsystemscope_texture_2k_stars_milky_way.jpg  2048x1024
8k variants (measured sizes):
https://upload.wikimedia.org/wikipedia/commons/0/04/Solarsystemscope_texture_8k_earth_daymap.jpg     8192x4096  4565076 B
https://upload.wikimedia.org/wikipedia/commons/7/70/Solarsystemscope_texture_8k_mars.jpg             8192x4096  8396951 B
https://upload.wikimedia.org/wikipedia/commons/d/d1/Solarsystemscope_texture_8k_moon.jpg             8192x4096 15030356 B
https://upload.wikimedia.org/wikipedia/commons/5/5e/Solarsystemscope_texture_8k_jupiter.jpg          4096x2048  3080980 B
https://upload.wikimedia.org/wikipedia/commons/1/1e/Solarsystemscope_texture_8k_saturn.jpg           4096x2048  1098204 B
https://upload.wikimedia.org/wikipedia/commons/e/eb/Solarsystemscope_texture_8k_stars.jpg            8192x4096  1753492 B
```

Note the naming trap: the files called `8k_jupiter` and `8k_saturn` are actually 4096x2048 on Commons, while `8k_earth`, `8k_mars`, `8k_moon`, `8k_stars` are genuinely 8192x4096.

Direct Solar System Scope (no CORS, download or proxy it):

```
https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg    463087 B
https://www.solarsystemscope.com/textures/download/2k_mars.jpg            750547 B
https://www.solarsystemscope.com/textures/download/{2k,4k,8k}_{earth_daymap,earth_nightmap,earth_clouds,moon,mars,jupiter,saturn,venus_surface,venus_atmosphere,mercury,uranus,neptune,sun,stars,stars_milky_way}.jpg
https://www.solarsystemscope.com/textures/download/2k_saturn_ring_alpha.png
https://www.solarsystemscope.com/textures/download/2k_earth_normal_map.tif
https://www.solarsystemscope.com/textures/download/2k_earth_specular_map.tif
```

NASA, public domain, mirror recommended:

```
https://visibleearth.nasa.gov/images/73934/december-blue-marble-next-generation   (page, 200)
https://eoimages.gsfc.nasa.gov/images/imagerecords/73000/73751/world.topo.bathy.200412.3x5400x2700.jpg   (timed out here)
https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_2048.jpg                    (timed out here)
https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg      (Moon color mosaic, ACAO mismatch)
https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_3_8bit.jpg        (Moon elevation, ACAO mismatch)
https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/{ZZ}/{YYY}/{XXX}.jpeg   (CORS OK)
```

Wikimedia Commons public domain NASA mirrors (measured, ACAO `*`):

```
https://upload.wikimedia.org/wikipedia/commons/5/56/Blue_Marble_Next_Generation_%2B_topography_%2B_bathymetry.jpg   3600x1800  Public domain
```

#### License summary

| Source | License | Attribution required | Runtime CORS |
|--------|---------|----------------------|--------------|
| three.js examples textures | MIT repo, NASA derived imagery is public domain | NASA, courteous | Yes (`*`) |
| Solar System Scope (own site) | CC BY 4.0 | Yes: "Solar System Scope" | No |
| Solar System Scope (Commons mirror) | CC BY 4.0 | Yes: "Solar System Scope" | Yes (`*`) |
| NASA Visible Earth, NASA SVS, NASA GIBS | Public domain (US Government work) | Not required, expected | GIBS yes, SVS no, eoimages unverified |
| USGS Astrogeology mosaics | Public domain, check per product credit | Per product | Unverified |
| Wikimedia Commons community maps | Varies (CC BY 2.0, CC BY SA) | Yes, per file | Yes (`*`) |

Practical rule for a hack week demo: put attribution in a credits line in the UI ("Planetary textures: Solar System Scope (CC BY 4.0). Earth imagery: NASA."), and prefer the Commons mirror or a local `public/textures/` copy so a flaky CDN cannot break the demo.

#### Practical implications

1. Replace `makeEarthTexture()` in `src/lib/textures.ts` with a `TextureLoader` load of `earth_atmos_2048.jpg` (or `earth_day_4096.jpg`) with the existing fallback to the procedural canvas, which the repo already does correctly in `Earth.tsx`.
2. Set `colorSpace = THREE.SRGBColorSpace`, `anisotropy = 8` (already done), and `texture.wrapS = THREE.RepeatWrapping` so the day and night maps can be blended in a custom shader.
3. For Moon, Mars, Jupiter, Saturn: add a small texture manifest (name, url, radius km, axial tilt, rotation period) and load on demand with `useLoader` so only the current body costs bandwidth.
4. Do not ship 8k textures by default. See Q5 for the GPU memory math.

---

### Q2. Satellite and debris data: CelesTrak

#### Key findings

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| GP query endpoint shape is `https://celestrak.org/NORAD/elements/gp.php?{QUERY}=VALUE[&FORMAT=VALUE]`, `{QUERY}` must be uppercase | CelesTrak GP documentation | High | Single fetch helper for every group |
| Formats: `TLE`, `3LE`, `2LE`, `XML`, `KVN`, `JSON`, `JSON-PRETTY`, `CSV`. Default is CSV as of 2026-05-09 | CelesTrak GP documentation | High | Pick per consumer |
| `FORMAT=csv` is preferred by CelesTrak and about 10 percent smaller than TLE; `FORMAT=json` is about 3 times the size of CSV | CelesTrak usage policy | High | Use CSV if you write a parser, JSON if you use `satellite.js` `json2satrec` |
| Browser fetch works: response carries `access-control-allow-origin: *` when an `Origin` header is present | measured for `GROUP=stations`, `GROUP=starlink`, `GROUP=active`, `GROUP=cosmos-2251-debris` | High | No proxy strictly required for CORS |
| GP data updates once every 2 hours, and the upstream 18 SDS source updates only 2 to 3 times per day | CelesTrak usage policy and GP FAQ | High | Poll at most once every 2 hours |
| CelesTrak now enforces one successful download per group per update window and returns HTTP 403 otherwise | measured live: second `GROUP=active` request returned 403 with body `GP data has not updated since your last successful download of GROUP=active at 2026-11-25 21:34:47 UTC. Data is updated once every 2 hours.` | High | Must cache server side and must handle 403 as "use cached copy", not as an error to retry |
| Any non-200 response (301, 403, 404, 500, 503) should stop the client; repeated retries get the IP firewalled | CelesTrak usage policy | High | One retry with backoff at most, then fall back to cache |
| TLE format cannot represent catalog numbers above 99999; 5 digit catalog numbers ran out 2026-07-11 | CelesTrak banner and GP docs | High | Prefer `FORMAT=csv` or `FORMAT=json` for long term correctness; TLE is fine today for the named groups |
| CelesTrak data is US Government produced and freely available; attribution to CelesTrak is customary, not legally required | CelesTrak usage policy | Medium | Put "Orbital data: CelesTrak" in credits |

#### Concrete fetch URLs (measured sizes, TLE format, object counts)

```
https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle            2184 B     13 objects   ISS, CSS, etc
https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle              26040 B   155 objects  bright, showy
https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle         1778952 B  ~7000 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=iridium-33-debris&FORMAT=tle   18312 B   109 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=fengyun-1c-debris&FORMAT=tle  334488 B  1991 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=cosmos-2251-debris&FORMAT=tle  97776 B   582 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=tle              5376 B    32 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=tle            12432 B    74 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=science&FORMAT=tle             7560 B    45 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=cubesat&FORMAT=tle            14280 B    85 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=education&FORMAT=tle           1008 B     6 objects
https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json          7113386 B   (measured, second request 403)
https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=tle               (single object, ISS)
https://celestrak.org/NORAD/elements/gp.php?NAME=COSMOS%202251%20DEB&FORMAT=tle
https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv              (preferred by CelesTrak)
```

Measured sample, proving format and cadence:

```
ISS (ZARYA)
1 25544U 98067A   26329.13827949  .00005332  00000+0  10279-3 0  9999
2 25544  51.6318 223.5844 0007439  62.9833 297.1915 15.49581308596703
```

Epoch `26329.13827949` is year 2026, day 329.138, that is 2026-11-25, so data was fresh at query time.

#### Recommended Next.js consumption pattern

Add `app/api/celestrak/route.ts`:

- `runtime = "nodejs"`.
- Query params `group` and `format`, validated against an allowlist (never forward arbitrary user input to CelesTrak).
- Server side `fetch` with `cache: "force-cache"` and `next: { revalidate: 7200 }` (2 hours, matching CelesTrak cadence).
- `accept-encoding: gzip` or `br` since CelesTrak explicitly supports and asks for compressed transfer.
- If the upstream response is 403 or 404, return the last good body you kept in a file under `.cache/` or in a module level variable, plus a header `X-Stale: true`. Never retry in a loop.
- Set `Access-Control-Allow-Origin: *` on your own response so the client can call you from anywhere, and add `Cache-Control: public, max-age=7200`.
- Keep the client side simple: `fetch("/api/celestrak?group=visual&format=tle")`, parse once, store in a `Float32Array` for positions.

Why proxy at all if CORS is fine: because CelesTrak enforces one download per update per IP, and every visitor on your deployment egress IP would otherwise count as a separate downloader. The usage policy explicitly tells organizations behind NAT to put a caching proxy in front. Your API route is that proxy.

#### Licensing and attribution

- Data: US Government work, free to use commercially and non-commercially, no license fee.
- Credit line: `Orbital data: CelesTrak (https://celestrak.org)`.
- Hard constraint: do not hammer. One download per group per 2 hours, stop on non-200, prefer CSV.

---

### Q3. Satellite propagation in the browser, and how it fits the Rust/WASM kernel

#### Key findings

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| `satellite.js` 7.2.0, MIT license, is the standard JS SGP4/SDP4 library | npm registry metadata: version 7.2.0, license MIT, `git://github.com/shashwatak/satellite-js.git` | High | `npm i satellite.js` |
| Public API: `twoline2satrec`, `json2satrec`, `propagate`, `sgp4`, `gstime`, `eciToEcf`, `eciToGeodetic`, `geodeticToEcf`, `ecfToLookAngles`, `dopplerFactor`, `sunPos`, shadow helpers, `SatRecError` | package `dist/index.d.ts` | High | No CSV parser exists, so `FORMAT=csv` needs a small mapper to the OMM fields |
| v7 added a C++ to WASM bulk propagation API: `createSingleThreadRuntime`, `createMultiThreadRuntime`, `BulkPropagator`, calculators, and `getRawOutput()` returning typed array views | satellite.js docs "Bulk Propagation API" | High | For tens of thousands of objects, write raw `Float64Array` straight into instanced buffers |
| Propagated position is ECI (TEME frame) in km, velocity in km/s, angles in radians | satellite.js quick start | High | Must map to scene units via the existing warp |
| MultiThreadRuntime needs `SharedArrayBuffer`, which needs cross origin isolation (COOP/COEP headers) | satellite.js docs | High | Not available in this app as configured; use SingleThreadRuntime or pure JS |
| The existing Rust kernel is a fixed step RK4 over a planar 2D state with point mass gravity `MU_E = 398600.4418`, `R_E = 6371`, no oblateness, no J2, no third body for satellites | read `wasm-src/src/physics/constants.rs`, `integrator.rs` | High | It is not an SGP4 propagator and cannot consume TLEs |
| Scene mapping already exists and is ECI consistent: `physicsToScene3(x, y, z)` gives scene `(x, z, -y)` scaled by `warpRadiusKm` | read `src/lib/scale.ts` | High | SGP4 output drops straight in |
| `warpRadiusKm` keeps true scale up to 8000 km radius, so an ISS altitude object sits 0.400 scene units above a 6.371 unit Earth | computed from `src/lib/scale.ts` | High | Debris will hug the surface; consider a display boost factor |

#### Two lane architecture (recommended)

Lane A, the player rocket: keep the existing Rust/WASM RK4 exactly as is. It is deterministic, tested, and the demo config depends on it.

Lane B, catalog satellites and debris: `satellite.js` SGP4. TLEs are mean elements that are only meaningful when propagated with SGP4 (they are fitted to that model's secular and periodic terms). Feeding TLEs into a generic RK4 with point mass gravity produces visibly wrong tracks within a day.

Do not cross the lanes. Do not feed SGP4 output into the RK4 kernel, and do not feed the RK4 state into SGP4. If a single kernel is ever wanted, add the `sgp4` crate to the Rust side, but that is not a hack week task.

#### Coordinate pipeline

```
CelesTrak TLE or OMM JSON
  -> twoline2satrec(line1, line2) or json2satrec(omm)   // SatRec
  -> propagate(satrec, date)  => { position: {x,y,z} in km, velocity: {x,y,z} in km/s }
  -> physicsToScene3(pos.x, pos.y, pos.z, out)          // scene units, y up
  -> instancedMesh.setMatrixAt(i, m) with m.setPosition(out)
```

Frame notes:

- `propagate` returns TEME, which for a demo is close enough to ECI. Do not apply `eciToEcf` unless you want satellites to sit over a rotating Earth, because that would require rotating the Earth texture by GMST in lockstep.
- The current Earth mesh rotates visually at `delta * 0.02` rad/s only while playing, which is not GMST. Decide deliberately: either (a) rotate the Earth mesh by `gstime(new Date())` so the ground track is honest, or (b) leave Earth static and accept that satellites are shown in an inertial frame. Option (b) is fine for a stylized demo and should be stated in the honesty panel.
- Time base: satellites use wall clock `Date.now()`. The rocket uses mission playback time. When the user scrubs, either propagate satellites at the scrubbed absolute time, or let them run live and label the mismatch.
- The rocket's physics plane is the ECI equatorial plane in the current mapping (2D physics `(x, y)` maps to scene `(x, 0, -y)`), so inclined satellite orbits will be visibly tilted relative to the rocket path. That is correct behavior, not a bug.

#### Performance profile for propagation

| Object count | Approach | Cost |
|--------------|----------|------|
| up to about 500 | pure JS `propagate` in `useFrame` | trivial, no worker |
| 500 to 5000 | pure JS `propagate` in a Web Worker at 4 to 10 Hz, post a `Float32Array` of positions | low, keeps main thread free |
| 10000 plus | `BulkPropagator` with `SingleThreadRuntime`, read `getRawOutput()` typed arrays, copy into instance matrices | best throughput, more setup |

`getRawOutput()` memory is reused between `run()` calls, so copy or upload before the next `run()`. `using` / explicit `dispose()` is mandatory or you leak WASM memory.

#### Sanity check you can run in the demo

From the measured ISS TLE above, mean motion 15.495813 rev/day gives:

- `n = 15.495813 * 2 * pi / 86400 = 1.13294e-3 rad/s`
- `a = (MU_E / n^2)^(1/3) = (398600.4418 / 1.28355e-6)^(1/3) = 6771 km`
- altitude `= a - R_E = 400 km`, which matches the real ISS
- period `= 1440 / 15.495813 = 92.93 min`, matches the real ISS

If a code change ever produces a different number, the mapping or the unit conversion is wrong.

---

### Q4. Procedural planet generation that complements real textures

#### Key findings

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| Real equirectangular albedo plus procedural detail layers is the standard hybrid | multiple repos below | High | Ship real maps, add motion and detail in shaders |
| Atmospheric scattering can be done with a single analytic Rayleigh plus Mie integral in one shell shader | wwwtyro/glsl-atmosphere (MIT), widely ported to three.js | High | Replace the current flat 1.03R BackSide sphere |
| Gas giant banding is cheap and convincing with domain warped fBm stretched along latitude | shahriar-ahmed-seam/genesis, anujyadav-dev/solar-system-3d | High | Jupiter and Saturn need no displacement, only animated band scroll |
| Rings are a `RingGeometry` with a 1D alpha ramp texture | Solar System Scope ships `2k_saturn_ring_alpha.png` at 2048x125; EepyBerry/lagrange implements per ring radii | High | Saturn and Uranus rings |
| Sphere UV pinches at the poles, which shows as smeared texture at the caps | three.js discourse threads on plate carree distortion | Medium | Acceptable at 2k with anisotropy 8; use a cube-sphere only if you displace terrain |
| Cube-sphere with six tiles gives uniform texel density and is the usual choice for displaced procedural planets | ZyFou/ProceduralTerrains (cube-sphere planet mode), prolearner/procedural-planet | Medium | Only needed if you want real terrain relief |
| Deterministic seedable generation lets the same planet appear for every visitor and can be generated by an AI agent | cedric-pouilleux/stellex-js | Medium | Ties into the Sant.ai angle in Q6 |

#### Concrete technique list

Surface detail on a real texture:

- Blend a second noise layer for roughness and a subtle normal perturbation, not for color, so the photo stays recognizable.
- Polar caps: latitude driven ramp on a real ice color, plus animated noise for the cap edge.
- Craters for the Moon and Mercury: hash based impact points, rendered as a darkening plus a rim highlight, added in the fragment shader.

Atmosphere shell:

- Cheap version already in the repo: `BackSide` sphere at 1.03R with additive blending plus a radial glow sprite.
- Better version: one `BackSide` sphere at about 1.03 to 1.05R running the `glsl-atmosphere` integral with `rPlanet = 6371e3`, `rAtmos = 6671e3`, `kRlh = (3.8e-6, 13.5e-6, 33.1e-6)`, `kMie = 21e-6`, `shRlh = 8e3`, `shMie = 1.2e3`, `g = 0.76`, and a sun direction uniform. This gives a real blue limb and a warm terminator.
- Planet specific presets: Earth blue, Mars thin butterscotch (lower density, smaller `rAtmos`), Venus thick pale yellow, gas giants nearly absent, Titan orange haze.

Rings:

- `RingGeometry(innerR, outerR, 128)`, `side: DoubleSide`, `transparent`, `depthWrite = false`.
- Sample the alpha ramp by UV x so ring bands line up.
- Add a self shadow: darken ring pixels whose position lies in the planet's shadow cylinder, otherwise rings look pasted on.

Gas giants:

- No bump, no specular.
- Fragment shader: `fBm(uv * vec2(4.0, 40.0) + warp)` with warp from a low frequency noise, scroll with `uTime`, which gives bands that drift.
- Great Red Spot: a second warped noise blob moved slowly in longitude.

Clouds:

- Separate sphere at 1.006R with the real cloud map, alpha modulated by a day/night term, rotating slightly faster than the surface.

#### Reference repositories worth reading before writing shaders

```
https://github.com/prolearner/procedural-planet        sky, water, atmosphere shells, noise
https://github.com/ZyFou/ProceduralTerrains            cube-sphere planet, clouds, noise stack compiled to GLSL
https://github.com/shahriar-ahmed-seam/genesis         biome surfaces, domain warped gas bands, rings, fresnel
https://github.com/EepyBerry/lagrange                  ring radii, Rayleigh and Mie presets
https://github.com/cedric-pouilleux/stellex-js          deterministic seedable bodies
https://github.com/wwwtyro/glsl-atmosphere             the scattering integral itself
https://pannacotta98.github.io/reports/Procedural_Planet.pdf   short write up of the whole pipeline
```

---

### Q5. Performance with many objects and large textures

#### Key findings

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| Each mesh is a draw call; keep to a few hundred, hard maximum 1000 | React Three Fiber scaling performance guide | High | One `InstancedMesh` per visual class, not one mesh per satellite |
| Instancing lets you render hundreds of thousands of objects in a single draw call | same guide | High | Debris fields are cheap if instanced |
| `setMatrixAt` then `instanceMatrix.needsUpdate = true` once per frame, not per instance | three.js InstancedMesh docs, R3F guide | High | Allocate one scratch `Object3D` outside the loop |
| Instanced meshes have a wrong default bounding sphere, so frustum culling drops instances | community reports and three.js issues | High | Set `mesh.frustumCulled = false` or set `geometry.boundingSphere` manually |
| GPU texture memory is W x H x 4 bytes plus mipmap overhead | three.js texture pipeline | High | 2k RGBA is about 8 MiB, 4k about 64 MiB, 8k about 128 MiB before mipmaps |
| KTX2 or Basis compressed textures cut that by 4 to 6 times | three.js KTX2Loader | High | Only worth it if you need 4k or 8k |
| Nested Suspense loading gives a low quality frame first, then high quality | R3F scaling performance guide | High | Show the planet in 2k immediately, swap to 4k when idle |
| `PerformanceMonitor` from drei adjusts quality from measured fps | R3F scaling performance guide | High | Drop dpr from 2 to 1 on weak devices |
| `frameloop="demand"` only helps when the scene can come to rest | R3F scaling performance guide | Medium | Not useful while satellites and the rocket are animating |

#### Recommended object budget for this demo

| Layer | Representation | Count |
|-------|----------------|-------|
| Earth, Moon, hero satellites (ISS, Hubble, Starlink shell sample) | individual meshes with real textures, LOD via drei `<Detailed>` | under 20 |
| Active satellites and named debris clouds | one `InstancedMesh` of a small octahedron or a billboard sprite, 1 material | 500 to 3000 |
| Bulk Starlink and generic debris | `THREE.Points` with a circular sprite texture and additive blending | 5000 to 10000 |
| Labels | drei `<Html>` only for the selected object, never for all | 1 at a time |

Update loop shape:

```
useFrame(() => {
  if (now - lastPropagateMs < 100) return;   // 10 Hz propagation ceiling
  for (i = 0; i < count; i++) {
    scratch.position.set(px[i], py[i], pz[i]);
    scratch.updateMatrix();
    mesh.setMatrixAt(i, scratch.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  lastPropagateMs = now;
});
```

Never `setState` per satellite per frame. Never allocate `new THREE.Matrix4()` inside the instance loop.

#### Texture streaming reality check

three.js has no built in tiled texture streaming. Your real options are:

1. Download once at build time into `public/textures/`, serve with long cache headers. Best for a demo, zero runtime risk.
2. Load on demand per planet with `useLoader` and `Suspense`, so only the visited body costs bandwidth.
3. NASA GIBS WMTS tiles at 512x512 JPEG, which do stream, but you must write the tile loader, the tile cache, and the LOD level selection. Not a hack week task.

Also note the repo's CSP allows `img-src 'self' data: blob: https:` and `connect-src 'self' https: wss:`, so both direct texture loads and API calls to CelesTrak are permitted without CSP changes.

---

### Q6. The Sant.ai angle: what an agent grounded in the knowledge base can honestly do

#### What the knowledge base currently contains (base 835, measured)

| File | Size | Content |
|------|------|---------|
| `README.md` | 139 B | `# Launch Lab Knowledge Base` plus one line: plain language guide and verification record, grounds the Flight Director agent |
| `knowledge-base.md` | 6477 B | Full plain language guide: what the sim is, how to use it, the three dials, the meaning of each verdict, the physics and its simplifications, the verification checks, the judged demo config, credits and limitations |
| `AGENTS.md` | 706 B | Santai boilerplate describing `media/` and `notes/` conventions |
| `STATS.md` | 0 B | empty |
| `notes/` | empty | nothing |
| `media/` | empty | nothing |

There is no astronomy, satellite, debris, or planetary content in the base today. It is entirely about the Launch Lab simulator.

#### Related Santai assets (measured)

- Agent 366, "Launch Lab Flight Director", model `claude-haiku-5-5`, owned by `ajeetkrish`, live at `https://hub.sant.ai/agents/366`. Its instructions say: ground every factual answer in knowledge base 835, short direct answers, use the visitor's words, never invent numbers, always say the model is a teaching toy not mission planning.
- Workflow 836, "Mission of the Day": cron `0 9 * * *` UTC, then `agent_prompt` draft, `write_file` into the KB, `request_approval`, `publish_version`. Next run 2026-11-26T09:00Z.
- Codebase 843 "Launch Lab 3D" and codebase 834 "Launch Lab Playground" are the deployed apps.
- No other base matching "space orbit satellite astronomy" is visible to this account.

#### Realistic in game value, ordered by cost

1. Zero credits, recommended: pre generated static grounding. Extend workflow 836, or add a sibling workflow, to write discovery cards, a satellite of the day, or short lore pages into base 835 on a schedule with human approval. A build script that reads those pages through the Santai base file API commits them as a JSON file in the repo. The game renders them with no runtime agent call. This matches the existing KB statement that the simulation runs on the visitor device and costs no credits.
2. Low credits, demo moment: a chat panel deep linking to `https://hub.sant.ai/agents/366`, labeled as the Flight Director. Honest, one line of code, but each chat bills credits against the 100 dollar budget, so cap it or gate it behind a button.
3. Needs plumbing, verify first: calling the agent from a Next.js route. The Santai tool surface available here exposes `ask_agent` and `get_agent_answer` as agent facing MCP tools, not as a documented public HTTP API for a web app. Confirm whether a Santai HTTP chat API exists and can hold a key server side before designing around it. If it does not, the fallback is the repo's existing MCP route (`app/api/mcp/route.ts`) exposed as a Santai agent connection, so the agent can pull live orbital numbers instead of the app pulling agent answers.
4. Highest demo value for the least money: let the agent do what it is good at, with data the game already computed. Give it the selected object's name, altitude, period, inclination, and the current debris counts, and ask for a two sentence explanation or a discovery blurb. Keep the honesty rules from the existing agent instructions.

Features that are safe and useful: explaining what a clicked object is, writing a discovery blurb for a procedurally generated planet, summarizing "what changed in orbit since yesterday" from two TLE snapshots, quizzing the player on orbital mechanics, and writing the mission debrief. All of these can be pre generated, which is why they are the right choice for a judged demo.

---

### Relevant equations

| Equation | Description | Variables |
|----------|-------------|-----------|
| `n = sqrt(MU_E / a^3)` | mean motion from semi-major axis, rad s | `MU_E = 398600.4418 km3 s-2`, `a` km |
| `a = (MU_E / n^2)^(1/3)` | semi-major axis from mean motion | `n` from TLE line 2 column 8, rev per day converted to rad s |
| `T = 2 * pi * sqrt(a^3 / MU_E)` | orbital period, seconds | `a` km |
| `v_circ = sqrt(MU_E / r)` | circular orbit speed | `r` km |
| `scene = (x, z, -y) * warpRadiusKm(r) / r` | existing ECI to scene mapping, y up | see `src/lib/scale.ts` `physicsToScene3` |
| `warpRadiusKm`: `r <= 8` identity, `8 < r <= 100` linear to 60 at r = 100, `100 < r <= 384.4` linear to 384.4, beyond `384.4 + ln(1 + over) * 20` | the existing display warp | `r` in units of 1000 km |
| `M = E - e * sin(E)` | Kepler equation, used inside SGP4, not needed directly | `M` mean anomaly, `E` eccentric anomaly, `e` eccentricity |
| `eciToEcf(p, gmst)` rotates by GMST about z | inertial to fixed frame | `gmst = gstime(date)` |
| `textureBytes ~ W * H * 4 * 4/3` | RGBA plus full mip chain | W, H pixels |
| `atmosphere(r, r0, pSun, iSun, rPlanet, rAtmos, kRlh, kMie, shRlh, shMie, g)` | single scattering shell integral | `rPlanet = 6371e3 m`, `rAtmos = 6671e3 m`, `kRlh = (3.8e-6, 13.5e-6, 33.1e-6)`, `kMie = 21e-6`, `g = 0.76` |

### Validation data

| Benchmark | Value | Source | Uncertainty |
|-----------|-------|--------|-------------|
| ISS TLE epoch | `26329.13827949`, that is 2026-11-25 | measured CelesTrak response | under 2 hours stale, CelesTrak cadence |
| ISS inclination from that TLE | 51.6318 deg | measured | matches published 51.64 deg |
| ISS mean motion from that TLE | 15.495813 rev per day | measured | matches published 15.49 rev/day |
| Derived ISS semi-major axis | 6771 km, altitude 400 km | computed with `MU_E` from `constants.rs` | analytic, exact given the elements |
| Derived ISS period | 92.93 min | computed | analytic |
| CelesTrak `GROUP=stations` TLE payload | 2184 bytes, 13 objects | measured 2026-11-25 | varies as objects change |
| CelesTrak `GROUP=visual` TLE payload | 26040 bytes, 155 objects | measured | varies |
| CelesTrak `GROUP=starlink` TLE payload | 1778952 bytes | measured | varies |
| CelesTrak `GROUP=fengyun-1c-debris` TLE payload | 334488 bytes, 1991 objects | measured | varies |
| CelesTrak `GROUP=active` JSON payload | 7113386 bytes | measured | varies |
| CelesTrak enforcement | HTTP 403 with explicit timestamp on second download inside a 2 hour window | measured live | exact wording may change |
| `earth_atmos_2048.jpg` | 512606 bytes, 2048x1024, ACAO `*` | measured | stable for a pinned three.js tag |
| `Solarsystemscope_texture_8k_moon.jpg` | 15030356 bytes, 8192x4096 | measured via Commons API | stable |
| Solar System Scope direct `2k_mars.jpg` | 750547 bytes, no ACAO | measured | may change if they add CORS |

### Practical implications

1. Ship a texture manifest file with url, license, credit, and resolution per body, and render a credits line automatically from it. That satisfies CC BY 4.0 and looks professional.
2. Proxy CelesTrak through one Next.js route with a 2 hour revalidate, an allowlist of groups, gzip, and a stale on 403 fallback. This is the single most important correctness decision in Q2.
3. Keep the rocket on the Rust RK4 lane and put every catalog object on the SGP4 lane. Never merge them.
4. Use `physicsToScene3` unchanged for satellites so satellites, the rocket, and the Moon share one scale authority.
5. Decide and document the Earth rotation story (GMST honest, or inertial and labeled), and decide whether to add a display boost for LEO altitude, since at true scale a 400 km orbit is only 0.4 units above a 6.371 unit Earth.
6. Budget textures at 2k, use 4k only for the Earth hero shot, and never ship 8k by default.
7. One `InstancedMesh` per class, one matrix update per frame at 10 Hz, `frustumCulled = false`, and `THREE.Points` for the bulk debris layer.
8. For the Sant.ai demo, pre generate the agent written content through the existing approved workflow pattern and commit it to the repo, then add the live chat link as an optional flourish.

### Citations

1. CelesTrak, "A New Way to Obtain GP Data (aka TLEs)", T.S. Kelso, updated 2026-06-23, https://celestrak.org/NORAD/documentation/gp-data-formats.php
2. CelesTrak, "CelesTrak Usage Policy", T.S. Kelso, updated 2026-11-16, https://celestrak.org/usage-policy.php
3. CelesTrak, Current Data (GP) group index, https://celestrak.org/NORAD/elements/
4. CelesTrak GP query endpoint, https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle
5. satellite.js documentation, "Quick Start" and "Bulk Propagation API", https://github.com/shashwatak/satellite-js and https://shashwatak.github.io/satellite-js/
6. satellite.js npm metadata, version 7.2.0, MIT, https://www.npmjs.com/package/satellite.js
7. three.js examples textures, https://threejs.org/examples/textures/planets/ and https://github.com/mrdoob/three.js/tree/r170/examples/textures/planets
8. three.js source, `Loader.crossOrigin = 'anonymous'`, node_modules/three/src/loaders/Loader.js
9. Solar System Scope textures, CC BY 4.0, https://www.solarsystemscope.com/textures/
10. Wikimedia Commons mirror of the Solar System Scope set, category https://commons.wikimedia.org/wiki/Category:Solar_System_Scope
11. NASA Visible Earth, Blue Marble collection, https://visibleearth.nasa.gov/collection/1484/blue-marble
12. NASA Scientific Visualization Studio, LROC Moon assets, https://svs.gsfc.nasa.gov/4720/
13. NASA GIBS WMTS capabilities, https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/1.0.0/WMTSCapabilities.xml
14. USGS Astrogeology Science Center, Map a Planet 2, https://pdsmaps.wr.usgs.gov and https://astrogeology.usgs.gov/search
15. React Three Fiber, "Scaling performance", https://r3f.docs.pmnd.rs/advanced/scaling-performance
16. three.js InstancedMesh documentation, https://threejs.org/docs/pages/InstancedMesh.html
17. wwwtyro, glsl-atmosphere, MIT, https://github.com/wwwtyro/glsl-atmosphere
18. prolearner, procedural-planet, https://github.com/prolearner/procedural-planet
19. ZyFou, ProceduralTerrains, https://github.com/ZyFou/ProceduralTerrains
20. shahriar-ahmed-seam, genesis, https://github.com/shahriar-ahmed-seam/genesis
21. EepyBerry, lagrange, https://github.com/EepyBerry/lagrange
22. cedric-pouilleux, stellex-js, https://github.com/cedric-pouilleux/stellex-js
23. Santai Hub knowledge base 835 "Launch Lab Knowledge Base", https://hub.sant.ai/base/835
24. Santai Hub agent 366 "Launch Lab Flight Director", https://hub.sant.ai/agents/366
25. Santai Hub workflow 836 "Mission of the Day", https://hub.sant.ai/base/836

### Verification checklist

- [x] Findings are from reputable sources (CelesTrak official docs, three.js and satellite.js official docs and source, NASA, USGS, React Three Fiber official docs)
- [x] Equations are correctly transcribed and cross checked against the repo's own `MU_E` and `R_E`
- [x] Validation data includes measured values with byte sizes and a stated uncertainty or freshness window
- [x] Practical implications are actionable against files that exist in this repo (`src/lib/scale.ts`, `src/lib/textures.ts`, `src/scene/Earth.tsx`, `app/api/mcp/route.ts`, `wasm-src/src/physics/`)
- [x] All sources cited
- [x] Research supports phase architecture decisions: two lane propagation, proxied CelesTrak, manifest driven textures, instanced rendering, pre generated agent content

### Risks

1. CelesTrak 403 enforcement. A demo room full of laptops on one NAT could exhaust the one download per update window for that IP and then everyone sees stale or empty data. Mitigate with the server side proxy, a 2 hour cache, a stale fallback body, and shipping a small pinned snapshot of `stations`, `visual`, and `iridium-33-debris` in the repo for offline fallback.
2. Texture host availability. eoimages.gsfc.nasa.gov timed out and SVS returns a mismatched CORS origin, so any NASA direct hotlink is a live demo risk. Mitigate by downloading into `public/textures/` at build time.
3. License hygiene. Solar System Scope is CC BY 4.0, not public domain. Missing attribution is a real compliance problem even in a hack demo. Mitigate with an automatic credits line.
4. Scale honesty. At true scale, LEO debris is a thin shell almost touching the Earth, which looks wrong even though it is right. If you add a display boost, label it in the existing honesty panel.
5. Frame mismatch. SGP4 is inertial, the current Earth mesh spins at an arbitrary visual rate, and the rocket runs on playback time. Three clocks that do not agree will be noticed by a judge. Pick one story and state it.
6. Credit burn. Live agent chat bills against the 100 dollar hack budget. Pre generate everything that can be pre generated.
7. Scope creep. Tiled streaming, cube-sphere terrain displacement, and multi-threaded bulk propagation are all real work. Cut them before cutting the texture manifest and the CelesTrak proxy.
