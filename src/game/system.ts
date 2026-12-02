// Void Chaser solar system catalog and TLE parser.
// Orbital elements are J2000 mean values, positions are approximate for
// display, not ephemeris grade.

import type {
  BodyDef,
  DebrisFieldDef,
  KeplerElements,
  SatelliteRecord,
  TextureManifestEntry,
} from "./types";

export const TEXTURE_MANIFEST: TextureManifestEntry[] = [
  {
    key: "sun",
    file: "/textures/sun.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "mercury",
    file: "/textures/mercury.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "venus",
    file: "/textures/venus.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "earth",
    file: "/textures/earth.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "earth-clouds",
    file: "/textures/earth-clouds.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "earth-night",
    file: "/textures/earth-night.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "earth-normal",
    file: "/textures/earth-normal.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "earth-specular",
    file: "/textures/earth-specular.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "moon",
    file: "/textures/moon.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "mars",
    file: "/textures/mars.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "jupiter",
    file: "/textures/jupiter.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "saturn",
    file: "/textures/saturn.jpg",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
  {
    key: "saturn-ring",
    file: "/textures/saturn-ring.png",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
    sourceUrl: "https://www.solarsystemscope.com/textures/",
  },
];

// Orbital elements are J2000 mean values, positions are approximate for
// display, not ephemeris grade.
export const BODIES: BodyDef[] = [
  {
    id: "sun",
    name: "Sun",
    kind: "star",
    radiusKm: 696340,
    muKm3s2: 1.32712440018e11,
    orbit: null,
    rotationPeriodS: 2200000,
    axialTiltDeg: 7.25,
    textureKey: "sun",
    tiers: [
      { tier: "mid", url: "/textures/sun.jpg", width: 2048, height: 1024 },
    ],
    color: "#ffd97d",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "mercury",
    name: "Mercury",
    kind: "planet",
    radiusKm: 2439.7,
    muKm3s2: 22031.8,
    orbit: {
      aKm: 57910000,
      e: 0.2056,
      iDeg: 7.005,
      raanDeg: 48.331,
      argPeriDeg: 29.124,
      meanAnomalyDeg: 174.796,
      epochS: 946728000,
    },
    rotationPeriodS: 5067000,
    axialTiltDeg: 0.03,
    textureKey: "mercury",
    tiers: [
      {
        tier: "mid",
        url: "/textures/mercury.jpg",
        width: 2048,
        height: 1024,
      },
    ],
    color: "#9c9c9c",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "venus",
    name: "Venus",
    kind: "planet",
    radiusKm: 6051.8,
    muKm3s2: 324858.6,
    orbit: {
      aKm: 108200000,
      e: 0.0068,
      iDeg: 3.395,
      raanDeg: 76.68,
      argPeriDeg: 54.884,
      meanAnomalyDeg: 50.115,
      epochS: 946728000,
    },
    rotationPeriodS: -2430000,
    axialTiltDeg: 177.4,
    textureKey: "venus",
    tiers: [
      { tier: "mid", url: "/textures/venus.jpg", width: 2048, height: 1024 },
    ],
    color: "#e8cda0",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "earth",
    name: "Earth",
    kind: "planet",
    radiusKm: 6371,
    muKm3s2: 398600.4418,
    orbit: {
      aKm: 149600000,
      e: 0.0167,
      iDeg: 0,
      raanDeg: 0,
      argPeriDeg: 102.947,
      meanAnomalyDeg: 357.517,
      epochS: 946728000,
    },
    rotationPeriodS: 86164,
    axialTiltDeg: 23.44,
    textureKey: "earth",
    tiers: [
      { tier: "mid", url: "/textures/earth.jpg", width: 2048, height: 1024 },
    ],
    color: "#4a90d9",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "moon",
    name: "Moon",
    kind: "moon",
    radiusKm: 1737.4,
    muKm3s2: 4902.8,
    orbit: {
      aKm: 384400,
      e: 0.0549,
      iDeg: 5.145,
      raanDeg: 125.08,
      argPeriDeg: 318.15,
      meanAnomalyDeg: 135.272,
      epochS: 946728000,
    },
    rotationPeriodS: 2360591,
    axialTiltDeg: 6.68,
    textureKey: "moon",
    tiers: [
      { tier: "mid", url: "/textures/moon.jpg", width: 2048, height: 1024 },
    ],
    color: "#b8b8b8",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "mars",
    name: "Mars",
    kind: "planet",
    radiusKm: 3389.5,
    muKm3s2: 42828.3,
    orbit: {
      aKm: 227900000,
      e: 0.0934,
      iDeg: 1.85,
      raanDeg: 49.558,
      argPeriDeg: 286.502,
      meanAnomalyDeg: 19.373,
      epochS: 946728000,
    },
    rotationPeriodS: 88643,
    axialTiltDeg: 25.19,
    textureKey: "mars",
    tiers: [
      { tier: "mid", url: "/textures/mars.jpg", width: 2048, height: 1024 },
    ],
    color: "#c1440e",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "jupiter",
    name: "Jupiter",
    kind: "planet",
    radiusKm: 69911,
    muKm3s2: 1.26686534e8,
    orbit: {
      aKm: 778600000,
      e: 0.0489,
      iDeg: 1.303,
      raanDeg: 100.464,
      argPeriDeg: 273.867,
      meanAnomalyDeg: 20.02,
      epochS: 946728000,
    },
    rotationPeriodS: 35730,
    axialTiltDeg: 3.13,
    textureKey: "jupiter",
    tiers: [
      {
        tier: "mid",
        url: "/textures/jupiter.jpg",
        width: 2048,
        height: 1024,
      },
    ],
    color: "#c88b3a",
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
  {
    id: "saturn",
    name: "Saturn",
    kind: "planet",
    radiusKm: 58232,
    muKm3s2: 3.7931187e7,
    orbit: {
      aKm: 1433500000,
      e: 0.0565,
      iDeg: 2.489,
      raanDeg: 113.665,
      argPeriDeg: 339.392,
      meanAnomalyDeg: 317.02,
      epochS: 946728000,
    },
    rotationPeriodS: 37026,
    axialTiltDeg: 26.73,
    textureKey: "saturn",
    tiers: [
      {
        tier: "mid",
        url: "/textures/saturn.jpg",
        width: 2048,
        height: 1024,
      },
    ],
    color: "#e3d5a8",
    ring: { innerKm: 74500, outerKm: 140220, textureKey: "saturn-ring" },
    credit: "Solar System Scope",
    license: "CC BY 4.0",
  },
];

export const DEBRIS_FIELDS: DebrisFieldDef[] = [
  {
    id: "leo-cosmos",
    name: "Cosmos 1408 debris",
    count: 900,
    seed: 1408,
    altitudeKm: [780, 850],
    inclinationDeg: 74,
    color: "#ffb86c",
  },
  {
    id: "leo-fengyun",
    name: "Fengyun 1C debris",
    count: 1200,
    seed: 1999,
    altitudeKm: [750, 900],
    inclinationDeg: 98.7,
    color: "#bd93f9",
  },
  {
    id: "leo-iridium",
    name: "Iridium 33 debris",
    count: 400,
    seed: 33,
    altitudeKm: [760, 790],
    inclinationDeg: 86.4,
    color: "#8be9fd",
  },
];

export const TLE_SOURCES: string[] = [
  "/data/stations.tle",
  "/data/visual.tle",
  "/data/iridium-33-debris.tle",
  "/data/fengyun-1c-debris.tle",
];

export function parseTLE(
  text: string,
  group: string = "catalog",
): SatelliteRecord[] {
  const lines = text.split("\n").map((line) => line.trim());
  const records: SatelliteRecord[] = [];

  for (let i = 0; i < lines.length - 1; i++) {
    const line1 = lines[i];
    if (!line1.startsWith("1 ")) {
      continue;
    }
    const line2 = lines[i + 1];
    if (!line2 || !line2.startsWith("2 ")) {
      continue;
    }

    let name = "";
    for (let j = i - 1; j >= 0; j--) {
      if (lines[j].length > 0) {
        name = lines[j];
        break;
      }
    }

    const noradId = Number(line1.slice(2, 7));
    if (!Number.isFinite(noradId)) {
      continue;
    }

    records.push({
      id: String(noradId),
      name,
      noradId,
      group,
      epoch: line1.slice(18, 32).trim(),
      line1,
      line2,
    });
    i++;
  }

  return records;
}

export function getBody(id: string): BodyDef | undefined {
  const lowered = id.toLowerCase();
  return BODIES.find((body) => body.id.toLowerCase() === lowered);
}
