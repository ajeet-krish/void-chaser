# Research Findings

Last updated: 2026-11-30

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

---

## 2026-11-30 - Endless space runner: gameplay and UI design research

Scope: gameplay and UI design for the pivot from solar-system flight sim to a Subway Surfers style endless runner in space. Six targets: sense of speed, genre conventions, steering model, obstacle/pickup collision, HUD, progression. Three reference games analysed: focop.games Estela Infinita (endless mode), nowheretogo.io, vengeful180-dot.github.io/Need4Space.

Sources are web documentation, shipped-game guides, and implementation write-ups. Numbers marked *shipped* come from shipped games or their official guides; numbers marked *tutorial* come from working implementations and are recommended starting points, not facts about commercial titles.

---

### T1. Sense of speed in open 3D space

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| FOV widening is the single cheapest speed cue: base 90-100 deg to 110-120 deg at max speed in racing games; a dash/boost kick of +12-18 deg (75 -> 90) returning over ~0.25 s | Jacob Spencer "The Speed Problem" (UE tuning); sharik.fr Game Feel Cookbook | Medium | Drive FOV from normalized speed with a damped kick on boost |
| A shipped three.js warp demo widens FOV 75 -> 92 deg while doubling point size, and computes streak length from speed | webdevpuneet.com three-starfield-warp | High (code verified) | Closest match to this repo's stack; copy the pattern |
| Streak particles: 1000 LineSegments desktop / 260 mobile, spawn ring radius 4-60, depth 300, streak length = 2 + warp*40, bright head + fading tail, additive blending, frustumCulled = false | shanebrumback.com three.js star-field tutorial | High (code verified) | Direct baseline for dust streaks |
| Ambient star field of 2600 points with perspective-divide recycling; a second reference uses 220 stars with trail length = speed * 0.075 | webdevpuneet.com; takayustudio.jp starfield reference | High | 2000-3000 points is plenty; more is wasted |
| Trail length proportional to speed is what makes acceleration readable; dots alone do not register speed changes. Leave an empty core around the view axis so stars crossing the center do not flicker | takayustudio.jp starfield reference | High | Use streak length = f(speed), and cull/soften stars within ~5 deg of the axis |
| Camera shake: trauma model (Squirrel Eiserloh, GDC 2016) - trauma 0..1 added by events, decays linearly (~0.9/s), visible shake = trauma^2, full-shake rotation 3 deg per axis, noise ~14 Hz | StraySpark docs (trauma defaults) | High | Hit shake trauma 1.0, ambient speed shake trauma 0.15 * (speed/vmax)^2 |
| High-speed shake magnitude ~0.004 at ~50 Hz in an arcade racing chase cam; speed-driven shake maps speed to amplitude/frequency through one curve | C.H.A.S.E.R camera_tunables.lua; StraySpark data-driven shake | Medium | One curve, no per-speed shake variants |
| Motion blur: camera motion blur amount 0.3-0.6 for racing, blur max 5-10 px; radial blur from the ship's screen position; temporal blend of previous frames needs 60 fps | Jacob Spencer; NVIDIA GPU Gems 3 ch. 27; Shawn Hargreaves | Medium | Radial blur is the affordable one; skip per-pixel velocity blur in a hack week |
| Edge effects that sell speed: peripheral streak/blur field that leaves the center clear, chromatic aberration at edges, vignette darkening with speed, speed lines scaled by speed | Elliot Couvignou "Adding the Feeling of Speed"; Unity NeonShooter screen FX ranges (vignette 0-1, aberration pulses 0-0.5, pulse duration 0.05-2 s) | High | Tunnel vignette: intensity 0 -> 0.45 across the speed range |
| Shipped space games: Elite Dangerous uses HUD speed lines (lines on the left/right of the HUD vector) rather than dust; Space Engineers' close-range "gforce particles" are divisive but repeatedly praised for speed feel; No Man's Sky reworked warp visuals/audio in Prisms and varies camera angle with pulse engine speed | Elite Dangerous wiki/forums; Space Engineers forum thread; nomanssky.com Prisms patch notes | Medium | HUD-space lines + dust field is the shipped-practice combination |
| Environment density matters more than particle count: objects rushing past (rocks, buoys, station trusses) give parallax that empty space cannot | critpoints.net "Feeling of Speed"; game dev stack exchange | High | Place slow parallax scenery (stations, ring debris) off the corridor axis |

Practical recipe (ordered by effect per cost): (1) speed-proportional streak particles, (2) FOV ramp + boost kick, (3) parallax scenery near the corridor, (4) vignette + edge blur, (5) trauma shake, (6) motion blur last.

### T2. Endless runner genre conventions

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| Three lanes is the sweet spot; two gives no choice, four overloads a glance. Subway Surfers removed Temple Run's turns and gyro because blind intersections and neck-twisting lost players | Game World Observer / App2top analyses; tyrbo.ai how-to | High | 3 lanes or a bounded corridor with equivalent readability |
| Obstacle spacing must be measured in TIME, not distance: gap = speed * interval keeps the reaction window constant as speed rises. Interval ~0.52 s (clamped 13-38 u) or speed * 0.62 | HashCoreAI Planet Surfer; gamegenres.labtecnosocial.org; webdevpuneet lane runner | High | Spawn rows at speed * 0.55-0.7 s |
| Reaction window floor: 250 ms is the human simple-reaction floor (Woods et al. 2015 measured 231-238 ms); a runner needs identification + choice, so target 400-500 ms, never below ~300 ms; a generator guide sets min spacing at 750 ms falling to no less than 420 ms | aitoolsforapps speed-ramp tool citing Woods et al.; endlessrunnerarcade.xyz generator guide | High | Compute vmax from legible runway: vmax = runway / 0.3 s |
| Speed ramps must saturate: v(t) = vmax - (vmax-v0)*e^(-t/tau) with tau ~40 s holds the window >= 300 ms forever; a linear ramp with no ceiling crosses the impossible band at second ~108 | aitoolsforapps "First 90 seconds" analysis with worked table | High | Use an exponential approach to a cap, never linear-unbounded |
| Shipped-style speed values: Subway Surfers 12 -> 27 m/s over ~175 s (community fit) or 13.6 -> 27.5 m/s; clean-room RE gives base 22, max 54, accel 0.5 m/s2; Roofrail 9 -> 18 m/s over 3 min; Last Runner 20 -> 30 m/s easing plus 4 m/s per km | reddit r/subwaysurfers curve fit; ahmedrazakhann clean-room RE; fluxnative Roofrail; onlinemoneygames Last Runner | Medium (community RE, not official) | Start 25, cap 60-65 u/s, reach cap in ~60-90 s |
| Solvability rules enforced AT placement time: never block every lane; pick the safe lane first and place hazards elsewhere; no two forced rows back to back; landing platform >= 0.33 s; gaps <= 55% of jump range | endlessrunnerarcade.xyz; HashCoreAI | High | Same rule for a space corridor: always leave a gap of >= 2 lane widths |
| Breather rows: ~12% of rows have zero obstacles plus extra pickups; first hazard > 1.5 s away; triple-blocking walls only after 400 m | HashCoreAI; fluxnative Roofrail | High | Pace the run so it does not stay at max stress |
| Difficulty is one normalized parameter d = clamp(distance / 5000): below d>0.15 usually one lane blocked; above, chance (0.35 + d*0.4) of two; obstacle type mix shifts with d | HashCoreAI Planet Surfer | High | One d drives spawn mix, speed, and pickup density |
| Recovery after a hit: 3 hits per run with 1.3 s invulnerability frames (blink); alternatively Subway Surfers' stumble - a side clip staggers and a second mistake ends the run, converting small errors into tension instead of instant failure | HashCoreAI; tyrbo.ai; Skeleton Run design doc (3 HP + i-frames + rewarded revive) | High | Recommend 3 hull points + 1.3 s i-frames + screen flash |
| Lives/respawn: No Where To Go gives 3 lives by default, respawns at the crash site with a moment of protection; Estela Infinita is 1 hit = run over unless shield/turbo | nowheretogo.io how-to-play (shipped); focop.games guide (shipped) | High | 3 lives is the forgiving default for a browser game |
| Near-miss scoring: Highway Hesi - 150 pts at 0.8-1.3 m gap, 300 at 0.38-0.8 m, 600 under 0.38 m, combo to x12 with a 3.6 s timer, contact resets to x1; Shuto Score - +0.25/+0.5/+1.0 combo by closeness, 10 s decay, two light contacts forgiven at -25% combo each | highwayhesi.com how-to-play; BeamNG Shuto Score docs | High | Tiers of graze bonus with a 3-4 s combo window |
| Coin/pickup placement rule: place coins along the already-validated safe route, arcing up where a jump is needed - "follow the coins" then works as a readability hint | endlessrunnerarcade.xyz; HashCoreAI (crystals in escape lane) | High | Generate route first, then dress it with pickups |
| Combo on pickups: Estela crystals chain up to x5 and break on collision or a gap in collection; Subway Surfers multiplier rises with missions/milestones | focop.games guide (shipped) | High | Coin combo x1..x5, 3 s decay |
| Run/session targets: first death should land at 40-70 s; average run ~70 s; session 3-6 min; first unlockable price <= 3 runs; script the first 90 s (10 s hook, one obstacle type first, second type by 10-40 s, first combo 40-70 s) | aitoolsforapps "First 90 seconds" | Medium | Target ~60-90 s runs, one-tap restart |
| Estela Infinita endless mode structure (shipped): sector every 150 km (sky changes, speed increases), lap 2 after sector 5 and faster, 3 stars per level (reach sector 3 / sector 5 / start lap 2), mid-sector fork (shortcut harder, main route safer with more crystals), score for distance, crystals, gates cleared and grazes | focop.games guide | High | Sector milestones are a cheap "world changes" beat |
| Powerups in the genre: shield (blue, up to 4 charges), magnet (pink), turbo (orange, passes through obstacles, extended by crystals), 2x (yellow) in Estela; jetpack/magnet/sneakers/multiplier/hoverboard in Subway Surfers | focop.games; tyrbo.ai | High | Magnet, shield, boost, x2 covers the set |
| Missions/progression: 3 missions at a time drawn from real runs, 7-day daily ladder where a skipped day waits instead of resetting, weekly Top Run board with rivals, star rating 0-3 at score thresholds, medals per distance band | fluxnative Roofrail; vibecode Subway Surfers template | Medium | Daily challenge = one seeded objective, no server |

### T3. Steering model for automatic forward flight

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| "Arcade automatic banking" is the genre standard: no roll key; the ship banks into turns by itself and levels out when input straightens (EVE Frontier flight mode); ARCX: "No keybind to roll. The ship handles its own banking when you turn"; Star Citizen IFCS auto-banks yaw turns to optimize thrust | EF-Map EVE Frontier controller blog; ARCX DSP-0003 devlog; Star Citizen engineering post | High | Derive roll from yaw rate, never expose roll to the player |
| Angular inertia matters for feel: the first EVE Frontier flight prototype was "technically correct and completely weightless"; adding angular inertia so the ship leans into a turn over ~1 s fixed it | EF-Map blog | High | Ease turn rate toward input (time constant ~0.25-0.5 s), bank over ~1 s |
| Auto-leveling: roll and pitch decay to neutral when input is released, with independent leveling rates; leveling amplified ~1.5x and authority reduced ~0.5x while braking | Sky Combat docs (Unity controller) | High | Level rate ~1.5-3 deg/s at neutral, stronger when braking/boosting |
| Input pipeline: deadzone -> response curve -> temporal smoothing (lerp), identical for keyboard and tilt; eliminates twitchiness while keeping intent | Sky Combat docs | High | Smooth input with lerp factor ~8-12 per second |
| Proven numeric mapping (shipped-quality three.js demo): lateral velocity -> roll via damp(roll, -vx * 0.18, 6), vertical velocity -> slight pitch damp(pitch, vy * 0.08, 6); camera trails ship at 0.55x lateral for parallax | shanebrumback.com three.js star-field tutorial | High (code verified) | Directly reusable bank coefficients |
| Throttle: automatic cruise is the accessibility trick - ARCX "manages it for you so you can spend your attention on aim, position, and timing"; Space/boost and S/brake are the only speed verbs | ARCX devlog | High | Fixed escalating speed + boost button, no throttle axis |
| Endless-runner speed control: escalating with a cap (see T2), plus a manual boost that raises speed ~1.5-1.6x while raising risk; No Where To Go lets speed rise indefinitely with a Shift boost and an autopilot (Q) that flies around rocks | aitoolsforapps; nowheretogo.io (shipped) | High | Boost = risk/reward: faster score, tighter windows |
| Camera for speed: chase camera with look-ahead, lateral lag 0.5-0.6x ship offset, slight FOV gain with speed, horizon lock optional | shanebrumback tutorial; Unity Arcade Plane Controller (look-ahead at high speed) | Medium | Camera lag 4-6/s damping, look-ahead ~6 u |
| Suggested mapping: W/S pitch (or A/D pitch), A/D yaw, derived bank; mouse-steer variant (ship follows pointer) is shipped in No Where To Go and Estela | nowheretogo.io; focop.games | High | Support WASD first, pointer steering as an option |

### T4. Obstacles, pickups, and high-speed collision

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| Tunneling condition: discrete checks fail when v*dt > w + 2r (per-tick travel exceeds wall thickness plus object diameter); at 60 u/s and 60 Hz that is 1 u per tick | GDCS tunneling cheat sheet | High | Any ship step larger than the smallest collider radius needs a sweep |
| The cheap correct test: swept segment/sphere from previous position to current position against obstacles grown by the ship radius; returns t in [0,1]; then place at p0 + t*(p1-p0) minus a 0.001-0.01 skin | GDCS; DigitalRune CCD docs | High | One capsule-vs-sphere sweep per frame per obstacle pair is enough |
| Swept tests are explicitly the pattern used by shipped-style runners: HashCoreAI's generator uses "a swept collision test (checking whether an obstacle crossed the collision window between two frames, so nothing tunnels through the ship at high speed) and 1.3 seconds of invulnerability" | HashCoreAI Planet Surfer | High | Matches T2 recovery numbers |
| CCD cost rules: enable only for fast/critical bodies; approximation errors are invisible at high speed; ignore rotation in sweeps; do not use CCD for objects already touching | DigitalRune CCD background; Unity CCD manual | High | Ship + fast debris only |
| Generate ahead / cull behind: frontier model generates while frontier < camera + viewRange * 1.5 (1.5 screens so speed spikes never outrun the generator), and prunes entities ~12 units behind the camera; memory stays flat for any run length | endlessrunnerarcade.xyz | High | Spawn window 1.5x view distance, despawn 10-15 u behind |
| Subway Surfers ships a trick for oncoming movers: the moving train's bounding box is placed statically at the point of contact based on current speed, so visually-moving obstacles are static for the physics engine | orcunnisli.com analysis | Medium | Oncoming debris can be treated as static at predicted contact |
| Object representation for space: instanced meshes per class (asteroid, satellite, coin) with frustumCulled = false, one matrix update per frame, THREE.Points for bulk - already the repo's established pattern | prior research (Q5, 2026-11-25) | High | Reuse instancing; pool rows, never allocate per spawn |
| Obstacle classes that read instantly: tumbling asteroid (dodge), debris/satellite slab (lane block), laser/gate corridor (thread the gap), mine (small, high penalty); No Where To Go adds rock-vs-rock collisions that throw new debris into the path as a dynamic hazard | focop.games; nowheretogo.io | High | 4 obstacle types is enough; add "collision throws debris" later if time |
| Pickup classes: crystal/coin (score), magnet, shield, boost/turbo, x2 multiplier; magnet radius pulling nearby pickups, shield absorbing one hit with blink i-frames, boost granting brief invulnerability while speeding | focop.games (shipped); Unity EndlessRunner template (magnet radius, jetpack auto-spawns coin lines) | High | 4 powerups, 4-10 s durations |
| Fairness detail: never place the same hazard type twice in a row (rhythm breaks pattern reading), and forbid overlapping recovery - a slide and a jump 300 ms apart is one impossible hazard | endlessrunnerarcade.xyz | High | Enforce at placement, not by validation afterward |

### T5. HUD for this genre

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| Shipped Subway Surfers HUD anatomy: pause button top-left; dark pill "multiplier + zero-padded score" top; coin pill below it; power-up timers bottom-left; action button (hoverboard) bottom-right; "Mission complete!" toasts | vibecode template reconstruction; Temple Run competitor analysis | High | Mirror this layout exactly; it is the genre's read order |
| Required readouts: current score with best underneath, distance, coin count, active power-up icons with countdown bars, combo multiplier with a timer bar, pause button (>= 44x44 px touch target), next-objective hint in the pause/game-over panel | Juneydijkstra Temple Run/Subway Surfers analysis; seeles.ai spec; highwayhesi | High | 7 elements max on screen during a run |
| Speed readout is optional but genre-adjacent: racing HUDs pair speed with a nitro bar; No Where To Go shows speed and distance units configurable (km/h, m/s...) and puts top speed on the results screen | highwayhesi; nowheretogo.io | Medium | Show speed only if it has a gameplay role (boost gating) |
| Near-miss feedback: floating label + points at the pass ("NEAR MISS / CLOSE CALL / INSANE"), combo bar draining, sound cue; floaters must not stack into the play area center | highwayhesi.com; LaneRush codecanyon | High | Spawn label at the ship, offset up-right, 0.8 s life |
| End screen: score, NEW HIGH SCORE ribbon, coins earned, distance, best, mission progress, one-tap PLAY again; Temple Run shows distance at top of screen during run | vibecode; Juneydijkstra | High | Restart in one tap, no interstitial before progress is shown |
| Typography: heavy display face, white text with dark outline, translucent navy panels, rounded glossy buttons; large zero-padded score digits | vibecode (Lilita One / Luckiest Guy style) | Medium | Any heavy sans with outline works; numbers must be tabular |
| Mobile: landscape for flight games (Nowheretogo forces landscape and rotates the canvas if held upright); desktop keyboard + mouse | nowheretogo.io (shipped) | High | Test16:9 landscape and phone portrait before judging layout |
| Keep the center of the screen clear: vignette and blur fields leave the center unobscured; the ship and the next hazard need an unoccluded read | Elliot Couvignou; takayustudio axis caution | High | HUD lives in the corners, nothing over the reticle |

### T6. Progression and objectives that fit one week

| Finding | Source | Confidence | Application |
|---------|--------|------------|-------------|
| Both reference games persist everything in localStorage with no account: NowhereToGo saves settings, records, discoveries "in your own browser on this device"; Estela saves crystals, upgrades, ships, stars and records per mode | nowheretogo.io FAQ; focop.games FAQ | High | Keys: best score, best distance, coin bank, settings, missions seen |
| Run-based scoring: distance + coins + multiplier, with one-time score milestones (2000 / 5000 / 10000) as progress rewards that do not reset | HashCoreAI | High | Milestones give "goals without a level system" |
| Missions: 3 concurrent objectives drawn from real runs ("collect 300 coins", "graze 12 rocks"), each a step harder; showing next objective on the run screen gives a second goal beyond distance | fluxnative Roofrail; vibecode | High | Implement 8-10 mission templates, pick 3 seeded by date |
| Daily-ish challenge without a server: 7-day reward ladder keyed on device date, skipped day waits rather than resets; a seeded daily run (seed from the date) is the honest version of a daily leaderboard | fluxnative Roofrail; HashCoreAI seeded PRNG (mulberry32) | High | Seed = date string; same seed = same track for everyone that day |
| Star rating 0-3 per run at score thresholds and distance-band medals on the game-over screen give structured goals cheaply | Unity EndlessRunner template; fluxnative | High | 3 stars: distance, no-hit, coin count |
| Hangar/upgrades: Estela sells shield-charge start upgrades and new ships with crystals, and unlocks levels by TOTAL flight time and total crystals so spending never reduces progress | focop.games (shipped) | High | Spendable currency + non-spendable lifetime progress is the key split |
| First-unlockable pricing audit: price / (coins per run) must be <= 3 runs, and 3 runs must fit a 3-6 min session | aitoolsforapps first-90-seconds | Medium | Price the first upgrade at <= ~400 coins |
| Revive/continue: rewarded revive or "use 1 key" with doubling cost is standard; one per run | Skeleton Run design doc; vibecode | Medium | Optional for a hack demo; skip ads |

### Reference game analysis

**Estela Infinita (focop.games/estela-infinita, shipped)** - Movement: free movement within a corridor (side to side and up/down, WASD/arrows or drag), not strict lanes. Obstacles: rocks, gates, laser barriers; crystals and colored powerup orbs (shield blue up to 4 charges, magnet pink, turbo orange that passes through obstacles and is extended by every 2 crystals, double yellow). Speed rises gradually sector by sector. Endless mode: sector every 150 km with sky change and acceleration; lap 2 begins after sector 5, faster; mid-sector the track forks (shortcut = more obstacles, main = safer + more crystals). Scoring: distance, crystals, gates/barriers passed, and grazes ("rozar" = near-miss points); crystal combo up to x5, lost on collision or a collection gap. One hit without shield/turbo ends the run. Progression: crystals buy hangar upgrades and ships, ranks Cadete to Admiral, 3 stars per level (sector 3, sector 5, lap 2), all in browser storage. What makes it feel fast: gradual acceleration + increasing hazard density + corridor walls + graze rewards for proximity.

**No Where To Go (nowheretogo.io, shipped)** - Movement: ship flies forward automatically along an endless path; player steers with mouse, arrows, WASD, touch drag, or tilt. Shift = boost, Q = autopilot (flies itself, steering around rocks; results show autopilot share), Esc/P pause. Obstacles: tumbling asteroids of every size; rock-on-rock collisions knock new debris into the path - a dynamic hazard generator. Difficulty: "the further you fly, the faster you go" - unbounded escalation, with boost as voluntary extra risk. Recovery: 3 lives by default; on a crash the ship continues from the hit point with a moment of protection; last life ends the run. HUD/results: distance, best distance, flight time, top speed, lives used, autopilot %, discoveries; settings include unit choices (km/h, m/s...), camera lean, steering sensitivity. Five ships with distinct collision shapes (size matters in tight gaps). Records in localStorage. What makes it feel fast: escalating speed + dense rock field parallax + boost + engine sound; it deliberately supports both tense and relaxing play.

**Need4Space (vengeful180-dot.github.io/Need4Space, shipped)** - Movement: lap-based free flight, not endless: HUD shows position (-/9), lap (1/3), lap times (last/best/total), score, hull (100), thrust/airbrake/drift controls, boost and "Slam" actions, speed in km/h, altitude, orbit camera, "engines off" state. It is a racing game with laps and a hull integrity system rather than an endless runner - useful mainly as a compact HUD reference: lap/position top, timing block on one side, hull and thrust bars bottom, speed bottom-center.

Common threads to steal: auto-forward flight with player steering only; escalating speed with a manual boost; 3-life + protected respawn OR shield powerup; browser-local records; results screen with distance/time/top speed; HUD confined to corners with score and combo top, powerup timers bottom.

### Relevant equations

| Equation | Description | Variables |
|----------|-------------|-----------|
| `window = viewDistance / speed >= 0.3 s` | reaction window; sets the speed cap | viewDistance = distance at which hazards become legible, speed in u/s |
| `v(t) = vmax - (vmax - v0) * exp(-t / tau)` | saturating speed ramp (never impossible) | v0 ~ 25, vmax ~ 60-65, tau ~ 40-45 s |
| `gap = speed * interval`, interval in [0.5, 0.7] s | time-based row spacing | clamp gap to [minGap, maxGap] in world units |
| `d = clamp(distance / 5000, 0, 1)` | single difficulty parameter | drives block probability, pickup density, obstacle mix |
| `pTwoBlock = 0.35 + d * 0.4` | chance of blocking two of three lanes | never block the third |
| `v * dt > w + 2r` | tunneling condition | per-tick travel vs collider thickness + diameter |
| `t = swept(prev, cur, shipRadius)` then `p = lerp(prev, cur, t) - skin` | swept collision resolution | skin 0.001-0.01 u |
| `fov = fovBase + (fovMax - fovBase) * (speed / vmax)` | speed-driven FOV | fovBase 62-65, fovMax 78-82 |
| `roll = damp(roll, -lateralVel * 0.18, 6)` | auto-bank from lateral velocity | coefficient 0.15-0.2, damp rate 4-6 |
| `shake = trauma^2 * maxAngle * noise(t * freq)` | trauma camera shake | maxAngle 3 deg, freq 14 Hz, decay 0.9/s |
| `streakLen = 2 + 40 * (speed / vmax)` | streak length from normalized speed | spawn ring r = 4 + rand*60, depth 300 |
| `comboTimer = 3.5 s` reset per near-miss/coin | combo decay | tiers x1..x5 (coins) or x1..x8 (grazes) |

### Validation data

| Benchmark | Value | Source | Uncertainty |
|-----------|-------|--------|-------------|
| Human simple reaction time floor | 231-238 ms (Woods et al. 2015, two experiments) | cited via aitoolsforapps | hardware-corrected ~213-220 ms |
| Recommended reaction target / floor for runners | 400-500 ms target, 300 ms floor, 250 ms impossible | aitoolsforapps; endlessrunnerarcade (420 ms hard floor) | design consensus, not a measured constant |
| Subway Surfers speed ramp | 12 -> 27 m/s over 175 s (linear fit); alt: base 22, max 54, accel 0.5 m/s2 | reddit community fit; clean-room RE repo | unofficial reverse engineering, +-30% |
| Row spacing interval | 0.52 s (13-38 u clamp); alt 0.62 * speed | HashCoreAI; webdevpuneet | tuned per game |
| Speed ramp parameters | 25 -> 62 u/s over ramp distance 4200 (exponential); log ramp vmax 30, tau 40 s | HashCoreAI; aitoolsforapps | tutorial values |
| Breather row rate | 12% of rows | HashCoreAI | tutorial value |
| Post-hit invulnerability | 1.3 s (two independent implementations) | HashCoreAI; webdevpuneet lane runner | tutorial consensus |
| Near-miss tiers (Highway Hesi, shipped) | 150 pts @ 0.8-1.3 m, 300 @ 0.38-0.8 m, 600 < 0.38 m; combo x12, 3.6 s timer | highwayhesi.com | shipped values |
| Streak particle counts | 1000 desktop / 260 mobile streaks; 2600 stars | shanebrumback; webdevpuneet | measured from code |
| FOV deltas | 75 -> 92 (warp), 62 + warp*18, base 90-100 -> 110-120 (racing), dash +12-18 deg / 0.25 s | shipped-quality demos; UE blog | genre-dependent |
| Camera shake defaults | 3 deg max rotation, 14 Hz, decay 0.9/s, exponent 2 | StraySpark trauma defaults | tool defaults, well-attended |
| Streak length formula | `2 + warp * 40` units; starfield trail `speed * 0.075` | shanebrumback; takayustudio | tutorial values |
| First-run timing targets | first death 40-70 s, average run ~70 s, session 3-6 min, first unlockable <= 3 runs | aitoolsforapps | market heuristics |
| Nowheretogo lives | 3 by default, protected respawn | nowheretogo.io shipped guide | exact |
| Estela sector length | 150 km per sector, lap 2 after sector 5 | focop.games shipped guide | exact |

### Practical implications

1. Build the speed feel in this order: streak particles -> FOV ramp -> parallax scenery -> vignette/edge blur -> trauma shake -> radial blur. Each is independent and tunable from one normalized `speed01` value.
2. Derive the speed cap from the legible runway before anything else: `vmax = viewDistance / 0.3 s`. If obstacles must be readable 30 u out, vmax = 100 u/s. Pin these two numbers in a constants file first (the HashCoreAI tuning process: one constants file, one parameter per iteration).
3. Use an exponential approach to vmax with tau ~40 s. A linear ramp with no ceiling guarantees an impossible band inside the first three minutes.
4. Space obstacle rows by time (`speed * 0.55..0.7 s`, clamped), never fixed distance. Generate at `camera + 1.5 * viewDistance`, cull 10-15 u behind.
5. Enforce solvability at placement: pick the safe corridor first, place hazards elsewhere, forbid two hard rows in a row, 12% breathers. No post-hoc validation.
6. Collision: swept capsule/sphere prev->cur against inflated obstacles (the repo has no physics engine for this loop, so hand-rolled sweep is correct), plus 1.3 s i-frames and 3 hull points.
7. Steering: no roll input; WASD -> yaw/pitch rates with input smoothing; roll derived from lateral velocity (~-0.18 coefficient) with angular inertia (~1 s lean-in) and auto-level on release; camera trails at 0.55x lateral with ~6 u look-ahead.
8. HUD: score+multiplier pill and coin pill top, pause top corner, powerup timers bottom-left, boost bottom-right, floating graze labels offset from center, nothing over the reticle, landscape-first.
9. Persistence: localStorage for best score, best distance, coin bank, settings, 3 concurrent missions, date-seeded daily run. Price the first upgrade at <= 3 runs of coins. Lifetime progress (total distance) must be separate from spendable currency.
10. Reference-specific: take Estela's sector milestones (every N km: sky change + speed step + star award), Nowheretogo's 3-life protected respawn and results screen (distance, time, top speed), and Need4Space's compact HUD grouping - but drop lap/position entirely; this game is endless.

### Recommended baseline parameters

Starting config for the first playable (desktop primary, three.js/R3F, 1 scene unit ~ 1 m):

```
SPEED
  v0                 25 u/s
  vmax               62 u/s            (exponential ramp, tau = 40 s)
  boost multiplier   1.6x for 4 s, cooldown 8 s
  speed01            = speed / vmax    (drives every visual effect)

CAMERA / FOV
  fovBase            64 deg
  fovMax             80 deg            (+16 deg across the range)
  fovKick            +6 deg on boost, 0.25 s in / 0.4 s out, hard cap 86
  camera lag         damp 5/s laterally (ship offset * 0.55), look-ahead 6 u
  shake (trauma)     speed: 0.15 * speed01^2 ; graze: 0.3 ; hit: 1.0
                     maxAngle 3 deg, freq 14 Hz, decay 0.9/s, exponent 2

SPEED PARTICLES
  ambient stars      2500 points (existing drei Stars count 5000 is fine)
  dust streaks       800 LineSegments desktop / 250 mobile, 1 draw call
  spawn ring         radius 4..60 u, depth 300 u, empty core ~6 deg
  streak length      2 + 38 * speed01 u, additive, bright head/fading tail
  lifetime           recycle at z > camera.z + 2 (wrap, never allocate)
  vignette           0 -> 0.45 with speed01 ; edge blur 0 -> 0.35

TRACK / SPAWN
  corridor           3 lanes, 4 u spacing (12 u wide), vertical band 8 u
  legible runway     40 u  -> reaction window 40/62 = 0.65 s at vmax
  spawn horizon      camera + 1.5 * viewDistance (viewDistance = 60 u)
  despawn            12 u behind camera
  row interval       speed * 0.6 s, clamped [15, 55] u
  difficulty d       clamp(distance / 5000, 0, 1)
  block chance       1 lane: baseline ; 2 lanes: 0.35 + d * 0.4 (never 3)
  breather rows      12% (0 obstacles + extra pickups)
  forced rows        max 1, never twice in a row, not before d = 0.06
  first hazard       > 1.5 s of clear flight
  obstacle types     asteroid (dodge), debris slab (block), gate (thread), mine

COLLISION / RECOVERY
  test               swept sphere prev->cur vs obstacles inflated by ship radius
  hull               3 points
  i-frames           1.3 s after a hit (blink)
  graze / near-miss  gap < 1.5 u and closing > 10 u/s -> +50 pts, combo +1
  combo              x1..x8, 3.5 s timer, reset on hit

PICKUPS
  coins              placed along the validated safe path, arcs over hazards
  coin combo         x1..x5, 3 s decay, reset on hit
  magnet radius      6 u, duration 8 s
  shield             absorbs 1 hit, 6 s (or until hit)
  boost pickup       +0.6x speed 4 s, brief invulnerability
  multiplier         x2 score, 10 s
  powerup cadence    1 per ~10 s / every 3rd row, never two in one row

SCORING / PROGRESSION (localStorage)
  score              distance(u) + 10/coin, times combo
  milestones         2000 / 5000 / 10000 one-time bonuses
  keys               bestScore, bestDistance, coinBank, settings,
                     missions[3], dailySeed (= date), lifetimeDistance
  first upgrade      <= 400 coins (<= 3 runs)
  run target         first death 40-70 s, cap reached ~60-90 s
  daily challenge    seed = date string -> same obstacle sequence, best score
```

Sanity check before tuning anything else: at vmax = 62 u/s with a 0.6 s row interval, rows are 37 u apart and the 40 u legible runway gives a 0.65 s window - comfortably above the 0.42 s floor - while `v*dt` at 60 fps is about 1 u per tick, so swept collision is mandatory for any collider thinner than ~2 u.

### Citations (new this entry)

1. Elliot Couvignou, "Adding the Feeling of Speed", 2024, https://elliotdev.gg/adding-the-feeling-of-speed/
2. Jacob Spencer, "The Speed Problem - Realistic Camera Effects in Unreal Engine", 2025, https://www.jacobspencer.dev/blog-posts/the-speed-problem.html
3. sharik.fr, "The Game Feel Cookbook: 20 Tricks", 2026, https://sharik.fr/game-feel/blog/en/game-feel-cookbook/
4. Shawn Hargreaves, "Motion Blur", 2007, https://shawnhargreaves.com/blog/motion-blur.html
5. NVIDIA, GPU Gems 3 ch. 27 "Motion Blur as a Post-Processing Effect", https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-27-motion-blur-post-processing-effect
6. critpoints.net, "Feeling of Speed", 2016, https://critpoints.net/2016/11/24/feeling-of-speed/
7. Shane Brumback, "Three.js Star Field Particle Systems", 2023, https://www.shanebrumback.com/tutorials/enhancing-your-website-with-threejs-star-field-particle-systems.html
8. webdevpuneet, "Three.js Starfield Warp", https://webdevpuneet.com/ui-snippets/three-starfield-warp/
9. takayustudio, "Starfield (Warp) 3D motion reference", https://takayustudio.jp/3d-motion-reference/items/starfield/
10. StraySpark, "Data-Driven Camera Shake" and noise/shake docs (trauma model after Squirrel Eiserloh, GDC 2016), 2026, https://www.strayspark.studio/blog/data-driven-camera-shake-reacts-to-gameplay
11. C.H.A.S.E.R, camera_tunables.lua, https://legacydmc.gitbook.io/chaser/the-config-folder/camera_tunables.lua
12. GDCS, "Tunneling & Continuous Collision cheat sheet", https://gdcs.coody.app/systems/collision/tunneling
13. DigitalRune, "Collision Detection Background Information", https://digitalrune.github.io/DigitalRune-Documentation/html/138fc8fe-c536-40e0-af6b-0fb7e8eb9623.htm
14. Unity, "Continuous collision detection (CCD)", https://docs.unity3d.com/2020.1/Documentation/Manual/ContinuousCollisionDetection.html
15. Orcun Nisli, "Endless Runners: Procedural Map Generation and Difficulty Curves", 2015, https://www.orcunnisli.com/post/2015/11/22/endless-runners-procedural-map-generation-and-difficulty-curves
16. Game World Observer, "Subway Surfers: a Gameplay Analysis", 2016, https://gameworldobserver.com/2016/06/24/subway-surfers-gameplay-analysis
17. App2top, "Subway Surfers Gameplay Analysis", 2013, https://app2top.com/deconstruction/subway-surfers-gameplay-analysis-20438.html
18. tyrbo.ai, "How to Make a Game Like Subway Surfers", 2026, https://tyrbo.ai/blog/how-to-make-a-game-like-subway-surfers
19. endlessrunnerarcade.xyz, "How Procedural Generation Works in Endless Runner Games", 2026, https://endlessrunnerarcade.xyz/guides/how-procedural-generation-works-in-runner-games/
20. HashCoreAI, "Cum proiectam un endless runner corect (Planet Surfer)", 2026, https://hashcoreai.com/blog/design-endless-runner-corect.html
21. aitoolsforapps, "Speed ramp and difficulty curve for endless runner" and "First 90 seconds of a runner", 2026, https://aitoolsforapps.com/subway-surfers-game-economy-difficulty-and-patterns-253/f/endless-runner-speed-ramp-difficulty-curve
22. Woods et al., "Factors influencing the latency of simple reaction time", Frontiers in Human Neuroscience, 2015 (reaction times 231/238 ms) - cited via [21]
23. gamegenres.labtecnosocial.org, "Endless Runner", https://gamegenres.labtecnosocial.org/en/generos/endless-runner/
24. Jan Kočur, "Endless runner game with dynamic difficulty adjustment", Charles University thesis, https://dspace.cuni.cz/bitstream/handle/20.500.11956/148732/120396947.pdf
25. Highway Hesi, "How to Play" (near-miss tiers, combo), https://www.highwayhesi.com/how-to-play
26. Shuto Score (BeamNG), combo and local leaderboard docs, https://www.beamng.com/resources/shuto-score.39913/
27. Skeleton Run Design Document (HP, i-frames, rewarded revive), https://apaganini.games/skeleton-run/Skeleton_Run_-_Design_Document.pdf
28. fluxnative, Roofrail endless runner template (missions, daily ladder, rules), https://fluxnative.app/templates/roofrail-endless-runner-game-app
29. vibecode, Subway Surfers clone template (HUD anatomy, screens), https://www.vibecodeapp.com/templates/subway-surfers
30. Juneydijkstra, Temple Run / Subway Surfers competitor analysis (HUD inventory), 2015, https://www.juneydijkstra.com/wp-content/uploads/2015/04/SAMPLE-Competitor-Analysis.pdf
31. Unity, Endless Runner Template asset store page (combo window, powerups, HUD), https://assetstore.unity.com/packages/templates/systems/endless-runner-template-infinite-runner-endless-runner-mobile-ru-362322
32. DanielLin0516/SUBWAY-SURFERS, three.js three-lane runner (12->27 m/s, chunk validation, localStorage), https://github.com/DanielLin0516/SUBWAY-SURFERS
33. ahmedrazakhann/rea-subway-surfers, clean-room RE (base 22, max 54, accel 0.5), https://github.com/ahmedrazakhann/rea-subway-surfers
34. focop.games, "Estela Infinita" guide (endless mode, powerups, combo, progression), https://focop.games/juegos/estela-infinita/
35. nowheretogo.io, "How to Play" (lives, autopilot, results, controls), https://nowheretogo.io/how-to-play.html
36. Need4Space, https://vengeful180-dot.github.io/Need4Space (HUD read from live page)
37. ARCX Fighters, "DSP-0003 Flight System" (auto-bank, automatic throttle), 2026, https://www.arcxfighters.com/dispatches/dispatch-0003-flight-system/
38. EF-Map, "Controller Support: Flight Mode" (EVE Frontier banking, angular inertia), 2026, https://ef-map.com/blog/controller-support-flight-mode
39. EVE Frontier support, "Flight 2.0 - Direct Control" (WASD pitch/yaw), https://support.evefrontier.com/hc/en-us/articles/24824074439964
40. Star Citizen, "Flight Model and Input Controls" (IFCS auto-banking), 2014, https://robertsspaceindustries.com/en/comm-link/engineering/13951-Flight-Model-And-Input-Controls
41. Sky Combat documentation (input pipeline, auto-leveling), https://croquis.app/sky-combat-documentation
42. Space Engineers forums, "Option to turn off PARTICLE EFFECTS" (speed-particle debate, Elite HUD lines), 2015, https://forum.keenswh.com/threads/option-to-turn-off-particle-effects.7365505/
43. No Man's Sky, "Prisms Update 3.5" (warp/pulse camera and particle rework), https://www.nomanssky.com/prisms-update/
44. Elite Dangerous Wiki, HUD center / speed indicator, https://elite.mistflux.co.uk/wiki/HUD/Center

### Verification checklist (new this entry)

- [x] Findings are from reputable sources: shipped-game guides (Estela, NowhereToGo, Highway Hesi), engine docs (Unity CCD), published analyses (GDC-derived trauma model, Woods et al. reaction times), and code-verified tutorials
- [x] Equations are correctly transcribed and cross checked against each other (reaction window vs row spacing vs speed cap sanity check)
- [x] Validation data includes uncertainty or provenance (shipped vs tutorial vs unofficial RE is labelled per row)
- [x] Practical implications are actionable against this repo (FlightRig.tsx steering, drei Stars in Starfield.tsx, instancing pattern from 2026-11-25 research)
- [x] All sources cited; reference games fetched live 2026-11-30 except Need4Space HUD, read from the loaded page
- [x] Research supports phase architecture decisions: one normalized speed01 drives all feel effects, time-based spawn cadence, swept collision, localStorage-only progression
