"use client";

// Backdrop is decorative atmosphere; the honesty panel already carries the parade and sky disclaimer.
// Stage skies are seeded per galaxy, deterministic.

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { mainRunner } from "../game/runner";
import { STAGE_CATALOG, currentStage, getStageState, previousStage, stageProgress } from "../game/stages";
import type { StageConfig } from "../game/types";

const TEXTURE_WIDTH = 4096;
const TEXTURE_HEIGHT = 2048;
const SPHERE_RADIUS = 12000;
const SPHERE_WIDTH_SEGMENTS = 48;
const SPHERE_HEIGHT_SEGMENTS = 32;
const SKY_DRIFT_RATE = 0.000008;

const NEBULA_BLOB_COUNT = 52;
const NEBULA_BRIGHT_CORE_COUNT = 3;
const NEBULA_REACH = 0.42;
const NEBULA_RADIUS_MIN = 80;
const NEBULA_RADIUS_SPAN = 340;
const NEBULA_ALPHA_MIN = 0.04;
const NEBULA_ALPHA_SPAN = 0.08;

const GALAXY_CENTER_X = 0.72;
const GALAXY_CENTER_Y = 0.42;
const GALAXY_DOT_COUNT = 4500;
const GALAXY_ARM_COUNT = 2;
const GALAXY_THETA_MAX = Math.PI * 4;
const GALAXY_R_BASE = 8;
const GALAXY_R_PER_THETA = 14;
const GALAXY_GLOW_RADIUS = 60;
const GALAXY_SQUASH = 0.62;
const GALAXY_TILT = -0.32;

const RING_RADIUS_MIN = 150;
const RING_RADIUS_MAX = 260;
const RING_SCATTER = 34;
const RING_DOT_COUNT = 1600;

const DUSTLANE_BLOB_COUNT = 30;
const DUSTLANE_SQUASH = 0.35;
const DUSTLANE_BAND = 0.3;
const DUSTLANE_CORE_X = 0.34;
const DUSTLANE_GLOW_RADIUS = 84;
const DUSTLANE_LANE_SIGMA = 70;
const DUSTLANE_DOT_COUNT = 240;

const TWIN_OFFSET = 180;
const TWIN_CLUSTER_SIGMA = 70;
const TWIN_DOT_COUNT = 1000;
const TWIN_SECONDARY_SCALE = 0.8;

const STAR_COUNT = 2600;

const STAR_WHITE_SHARE = 0.78;
const STAR_BLUE_SHARE = 0.9;
const STAR_PALE_BLUE = "#C8D8FF";
const STAR_WARM = "#FFE3C4";

type Rgb = {
  r: number;
  g: number;
  b: number;
};

type SkyPalette = StageConfig["palette"];

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

function lerpRgb(from: Rgb, to: Rgb, t: number): Rgb {
  return {
    r: from.r + (to.r - from.r) * t,
    g: from.g + (to.g - from.g) * t,
    b: from.b + (to.b - from.b) * t,
  };
}

function rgba(color: Rgb, alpha: number): string {
  const r = Math.round(color.r);
  const g = Math.round(color.g);
  const b = Math.round(color.b);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function makeGaussian(rand: () => number): () => number {
  return () => {
    const u = Math.max(rand(), 1e-9);
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
}

function paintGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: Rgb,
  alpha: number
): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, rgba(color, alpha));
  gradient.addColorStop(0.45, rgba(color, alpha * 0.4));
  gradient.addColorStop(1, rgba(color, 0));
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function paintCoreGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: Rgb,
  intensity = 1
): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, rgba(color, 0.5 * intensity));
  gradient.addColorStop(0.35, rgba(color, 0.16 * intensity));
  gradient.addColorStop(1, rgba(color, 0));
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function paintLaneGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: Rgb,
  alpha: number,
  width: number
): void {
  const drawAt = (centerX: number): void => {
    context.save();
    context.translate(centerX, y);
    context.scale(1, DUSTLANE_SQUASH);
    paintGlow(context, 0, 0, radius, color, alpha);
    context.restore();
  };
  drawAt(x);
  if (x < radius) {
    drawAt(x + width);
  } else if (x > width - radius) {
    drawAt(x - width);
  }
}

function drawNebula(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  palette: SkyPalette
): void {
  const clouds = palette.clouds.map(hexToRgb);
  const bright = clouds[2];

  context.globalCompositeOperation = "lighter";
  for (let i = 0; i < NEBULA_BLOB_COUNT; i += 1) {
    const x = Math.pow(rand(), 1.35) * width * NEBULA_REACH;
    const y = rand() * height;
    const radius = NEBULA_RADIUS_MIN + rand() * NEBULA_RADIUS_SPAN;
    const alpha = NEBULA_ALPHA_MIN + rand() * NEBULA_ALPHA_SPAN;
    const color = clouds[i % clouds.length];
    paintGlow(context, x, y, radius, color, alpha);
  }
  for (let i = 0; i < NEBULA_BRIGHT_CORE_COUNT; i += 1) {
    const x = Math.pow(rand(), 1.6) * width * 0.34;
    const y = rand() * height;
    const radius = 60 + rand() * 80;
    paintGlow(context, x, y, radius, bright, 0.2);
  }
  context.globalCompositeOperation = "source-over";
}

function drawSpiralGalaxy(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  palette: SkyPalette
): void {
  const centerX = width * GALAXY_CENTER_X;
  const centerY = height * GALAXY_CENTER_Y;
  const core = hexToRgb(palette.core);
  const arm = hexToRgb(palette.arm);
  const gaussian = makeGaussian(rand);
  const maxRadius = GALAXY_R_BASE + GALAXY_THETA_MAX * GALAXY_R_PER_THETA;
  const cosTilt = Math.cos(GALAXY_TILT);
  const sinTilt = Math.sin(GALAXY_TILT);

  context.globalCompositeOperation = "lighter";

  paintCoreGlow(context, centerX, centerY, GALAXY_GLOW_RADIUS, core);

  for (let i = 0; i < GALAXY_DOT_COUNT; i += 1) {
    const armIndex = i % GALAXY_ARM_COUNT;
    const theta = rand() * GALAXY_THETA_MAX;
    const scatter = 3 + theta * GALAXY_R_PER_THETA * 0.05;
    const radius = Math.max(
      2,
      GALAXY_R_BASE + theta * GALAXY_R_PER_THETA + gaussian() * scatter
    );
    const angle = theta + armIndex * Math.PI + gaussian() * 0.06;
    const localX = Math.cos(angle) * radius;
    const localY = Math.sin(angle) * radius * GALAXY_SQUASH;
    const x = centerX + localX * cosTilt - localY * sinTilt;
    const y = centerY + localX * sinTilt + localY * cosTilt;
    const t = Math.min(radius / maxRadius, 1);
    const color = t < 0.5 ? lerpRgb(core, arm, t * 2) : arm;
    const alpha = (0.9 - t * 0.85) * (0.45 + rand() * 0.55);
    const size = 0.5 + rand() * 1.4;
    context.fillStyle = rgba(color, alpha);
    context.beginPath();
    context.arc(x, y, size / 2, 0, Math.PI * 2);
    context.fill();
  }

  context.globalCompositeOperation = "source-over";
}

function drawRingGalaxy(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  palette: SkyPalette
): void {
  const centerX = width * GALAXY_CENTER_X;
  const centerY = height * GALAXY_CENTER_Y;
  const core = hexToRgb(palette.core);
  const arm = hexToRgb(palette.arm);
  const gaussian = makeGaussian(rand);
  const midRadius = (RING_RADIUS_MIN + RING_RADIUS_MAX) / 2;
  const radiusSpan = RING_RADIUS_MAX - RING_RADIUS_MIN;
  const cosTilt = Math.cos(GALAXY_TILT);
  const sinTilt = Math.sin(GALAXY_TILT);

  context.globalCompositeOperation = "lighter";

  paintCoreGlow(context, centerX, centerY, GALAXY_GLOW_RADIUS, core);

  for (let i = 0; i < RING_DOT_COUNT; i += 1) {
    const angle = rand() * Math.PI * 2;
    const raw = midRadius + gaussian() * RING_SCATTER;
    const radius = Math.min(RING_RADIUS_MAX, Math.max(RING_RADIUS_MIN, raw));
    const localX = Math.cos(angle) * radius;
    const localY = Math.sin(angle) * radius * GALAXY_SQUASH;
    const x = centerX + localX * cosTilt - localY * sinTilt;
    const y = centerY + localX * sinTilt + localY * cosTilt;
    const t = (radius - RING_RADIUS_MIN) / radiusSpan;
    const color = t < 0.5 ? lerpRgb(core, arm, t * 2) : arm;
    const alpha = (0.85 - t * 0.6) * (0.45 + rand() * 0.55);
    const size = 0.5 + rand() * 1.4;
    context.fillStyle = rgba(color, alpha);
    context.beginPath();
    context.arc(x, y, size / 2, 0, Math.PI * 2);
    context.fill();
  }

  context.globalCompositeOperation = "source-over";
}

function drawDustlaneGalaxy(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  palette: SkyPalette
): void {
  const core = hexToRgb(palette.core);
  const arm = hexToRgb(palette.arm);
  const clouds = palette.clouds.map(hexToRgb);
  const gaussian = makeGaussian(rand);
  const laneY = height * 0.5;

  context.globalCompositeOperation = "lighter";

  for (let i = 0; i < DUSTLANE_BLOB_COUNT; i += 1) {
    const x = rand() * width;
    const y = laneY + (rand() - 0.5) * height * DUSTLANE_BAND;
    const radius = NEBULA_RADIUS_MIN + rand() * NEBULA_RADIUS_SPAN;
    const alpha = NEBULA_ALPHA_MIN + rand() * NEBULA_ALPHA_SPAN;
    const color = clouds[i % clouds.length];
    paintLaneGlow(context, x, y, radius, color, alpha, width);
  }

  paintCoreGlow(context, width * DUSTLANE_CORE_X, laneY, DUSTLANE_GLOW_RADIUS, core);

  for (let i = 0; i < DUSTLANE_DOT_COUNT; i += 1) {
    const x = rand() * width;
    const y = laneY + gaussian() * DUSTLANE_LANE_SIGMA;
    const spread = Math.abs(gaussian());
    const t = Math.min(spread * 0.5, 1);
    const color = t < 0.5 ? lerpRgb(core, arm, t * 2) : arm;
    const alpha = (0.9 - t * 0.6) * (0.45 + rand() * 0.55);
    const size = 0.8 + rand() * 2;
    paintStar(context, x, y, size / 2, color, alpha, width);
  }

  context.globalCompositeOperation = "source-over";
}

function drawTwinGalaxy(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  palette: SkyPalette
): void {
  const centerX = width * GALAXY_CENTER_X;
  const centerY = height * GALAXY_CENTER_Y;
  const core = hexToRgb(palette.core);
  const arm = hexToRgb(palette.arm);
  const gaussian = makeGaussian(rand);
  const leftX = centerX - TWIN_OFFSET / 2;
  const rightX = centerX + TWIN_OFFSET / 2;

  context.globalCompositeOperation = "lighter";

  paintCoreGlow(context, leftX, centerY, GALAXY_GLOW_RADIUS, core);
  paintCoreGlow(
    context,
    rightX,
    centerY,
    GALAXY_GLOW_RADIUS * TWIN_SECONDARY_SCALE,
    core,
    TWIN_SECONDARY_SCALE
  );

  const drawCluster = (clusterX: number, scale: number): void => {
    for (let i = 0; i < TWIN_DOT_COUNT; i += 1) {
      const spread = Math.abs(gaussian());
      const radius = spread * TWIN_CLUSTER_SIGMA * scale;
      const angle = rand() * Math.PI * 2;
      const x = clusterX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius * GALAXY_SQUASH;
      const t = Math.min(spread * 0.5, 1);
      const color = t < 0.5 ? lerpRgb(core, arm, t * 2) : arm;
      const alpha = (0.9 - t * 0.85) * (0.45 + rand() * 0.55) * scale;
      const size = 0.5 + rand() * 1.4;
      context.fillStyle = rgba(color, alpha);
      context.beginPath();
      context.arc(x, y, size / 2, 0, Math.PI * 2);
      context.fill();
    }
  };

  drawCluster(leftX, 1);
  drawCluster(rightX, TWIN_SECONDARY_SCALE);

  context.globalCompositeOperation = "source-over";
}

function drawSky(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  stage: StageConfig
): void {
  switch (stage.composition) {
    case "ring":
      drawRingGalaxy(context, rand, width, height, stage.palette);
      break;
    case "dustlane":
      drawDustlaneGalaxy(context, rand, width, height, stage.palette);
      break;
    case "twin":
      drawTwinGalaxy(context, rand, width, height, stage.palette);
      break;
    case "spiral":
    default:
      drawSpiralGalaxy(context, rand, width, height, stage.palette);
      break;
  }
}

function paintStar(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: Rgb,
  alpha: number,
  width: number
): void {
  context.fillStyle = rgba(color, alpha);
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  if (x < radius) {
    context.beginPath();
    context.arc(x + width, y, radius, 0, Math.PI * 2);
    context.fill();
  } else if (x > width - radius) {
    context.beginPath();
    context.arc(x - width, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

function drawStarField(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number,
  palette: SkyPalette
): void {
  const tint = hexToRgb(palette.starTint);
  const paleBlue = hexToRgb(STAR_PALE_BLUE);
  const warm = hexToRgb(STAR_WARM);

  for (let i = 0; i < STAR_COUNT; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const radius = (0.4 + rand() * 0.8) / 2;
    const alpha = 0.25 + rand() * 0.65;
    const roll = rand();
    let color = tint;
    if (roll >= STAR_WHITE_SHARE && roll < STAR_BLUE_SHARE) {
      color = paleBlue;
    } else if (roll >= STAR_BLUE_SHARE) {
      color = warm;
    }
    paintStar(context, x, y, radius, color, alpha, width);
  }
}

const STAGE_IMAGE_SOURCES: ReadonlyArray<readonly [string, string]> = [
  ["violet-drift", "/images/stage-violet.jpg"],
  ["emerald-reach", "/images/stage-emerald.jpg"],
  ["ember-wastes", "/images/stage-ember.jpg"],
  ["ice-hollow", "/images/stage-ice.jpg"],
  ["amber-shroud", "/images/stage-amber.jpg"],
  ["rose-cascade", "/images/stage-rose.jpg"],
  ["silver-veil", "/images/stage-silver.jpg"],
  ["event-horizon", "/images/stage-event.jpg"],
];

const stageImages = new Map<string, HTMLImageElement | null>(
  STAGE_IMAGE_SOURCES.map(
    ([stageId]): readonly [string, HTMLImageElement | null] => [stageId, null]
  )
);

let stageImageLoads: Promise<void>[] | null = null;
let stageImagesRepainted = false;

/**
 * Kicks the mapped stage photo loads exactly once and returns their promises.
 * Keyed by stage id so catalog index shifts cannot misassign a photo.
 * Called from the component's useMemo rather than module scope because a
 * "use client" module still evaluates during SSR, where `Image` does not
 * exist; useMemo only runs client-side.
 */
function kickStageImageLoads(): Promise<void>[] {
  if (stageImageLoads) {
    return stageImageLoads;
  }
  stageImageLoads = STAGE_IMAGE_SOURCES.map(
    ([stageId, src]) =>
      new Promise<void>((resolve) => {
        const image = new Image();
        image.onload = () => {
          stageImages.set(stageId, image);
          resolve();
        };
        image.onerror = () => {
          stageImages.set(stageId, null);
          resolve();
        };
        image.src = src;
      })
  );
  return stageImageLoads;
}

function drawStagePhoto(
  context: CanvasRenderingContext2D,
  stage: StageConfig,
  photo: HTMLImageElement
): void {
  const base = stage.palette.base;
  const unifier = stage.palette.clouds[2];

  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.drawImage(photo, 0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);

  context.globalCompositeOperation = "multiply";
  context.globalAlpha = 0.45;
  context.fillStyle = base;
  context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);

  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 0.12;
  context.fillStyle = unifier;
  context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);

  context.globalAlpha = 1;
  const cornerReach = Math.hypot(TEXTURE_WIDTH / 2, TEXTURE_HEIGHT / 2);
  const vignette = context.createRadialGradient(
    TEXTURE_WIDTH / 2,
    TEXTURE_HEIGHT / 2,
    0,
    TEXTURE_WIDTH / 2,
    TEXTURE_HEIGHT / 2,
    cornerReach
  );
  vignette.addColorStop(0, rgba(hexToRgb(base), 0));
  vignette.addColorStop(1, rgba(hexToRgb(base), 0.5));
  context.fillStyle = vignette;
  context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);

  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
}

function paintStage(canvas: HTMLCanvasElement, stage: StageConfig): void {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const rand = mulberry32(stage.seed);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.fillStyle = stage.palette.base;
  context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const photo = stageImages.get(stage.id) ?? null;
  if (photo) {
    drawStagePhoto(context, stage, photo);
  }
  drawNebula(context, rand, TEXTURE_WIDTH, TEXTURE_HEIGHT, stage.palette);
  drawSky(context, rand, TEXTURE_WIDTH, TEXTURE_HEIGHT, stage);
  drawStarField(context, rand, TEXTURE_WIDTH, TEXTURE_HEIGHT, stage.palette);
}

function buildBackdropTexture(stage: StageConfig): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_HEIGHT;
  paintStage(canvas, stage);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 16;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

const stageTextureCache = new Map<string, THREE.CanvasTexture>();

function stageTexture(stage: StageConfig): THREE.CanvasTexture {
  const cached = stageTextureCache.get(stage.id);
  if (cached) {
    return cached;
  }
  const built = buildBackdropTexture(stage);
  stageTextureCache.set(stage.id, built);
  return built;
}

/**
 * Once all photo loads have settled, repaint every cached stage canvas in
 * place so photo-based skies appear without swapping texture objects or
 * material maps. Stages whose photo failed or that have no mapped photo
 * repaint procedural-only, identical to their initial build. Runs at most
 * once across remounts. Iterates the cache so index positions stay irrelevant.
 */
function repaintCachedBackdrops(): void {
  if (stageImagesRepainted) {
    return;
  }
  stageImagesRepainted = true;
  for (const [stageId, cached] of stageTextureCache) {
    const stage = STAGE_CATALOG.find((entry) => entry.id === stageId);
    if (!stage) {
      continue;
    }
    const canvas = cached.image as HTMLCanvasElement;
    paintStage(canvas, stage);
    cached.needsUpdate = true;
  }
}

export default function SpaceBackdrop() {
  const textures = useMemo(() => {
    const built = new Map<string, THREE.CanvasTexture>();
    for (const stage of STAGE_CATALOG) {
      built.set(stage.id, stageTexture(stage));
    }
    Promise.all(kickStageImageLoads()).then(repaintCachedBackdrops);
    return built;
  }, []);

  const sphereGeometry = useMemo(
    () =>
      new THREE.SphereGeometry(
        SPHERE_RADIUS,
        SPHERE_WIDTH_SEGMENTS,
        SPHERE_HEIGHT_SEGMENTS
      ),
    []
  );

  const materials = useMemo(() => {
    const fallback = textures.values().next().value ?? null;
    const curr = new THREE.MeshBasicMaterial({
      map: textures.get(currentStage().id) ?? fallback,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const prev = new THREE.MeshBasicMaterial({
      map: textures.get(previousStage().id) ?? fallback,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    return { curr, prev };
  }, [textures]);

  const prevMesh = useRef<THREE.Mesh>(null);
  const lastCurrId = useRef<string | null>(null);
  const lastPrevId = useRef<string | null>(null);

  useFrame(() => {
    const state = getStageState();
    const progress = stageProgress();
    const currConfig = currentStage();
    const prevConfig = previousStage();
    const settled = state.prevIndex === state.index || progress >= 1;

    if (lastCurrId.current !== currConfig.id) {
      const next = textures.get(currConfig.id);
      if (next) {
        materials.curr.map = next;
      }
      lastCurrId.current = currConfig.id;
    }

    if (settled) {
      materials.curr.opacity = 1;
      if (prevMesh.current) {
        prevMesh.current.visible = false;
      }
    } else {
      if (lastPrevId.current !== prevConfig.id) {
        const next = textures.get(prevConfig.id);
        if (next) {
          materials.prev.map = next;
        }
        lastPrevId.current = prevConfig.id;
      }
      if (prevMesh.current) {
        prevMesh.current.visible = true;
      }
      materials.prev.opacity = 1;
      materials.curr.opacity = Number.isFinite(progress)
        ? Math.min(1, Math.max(0, progress))
        : 0;
    }

    const runner = mainRunner();
    const drift = runner.distance * SKY_DRIFT_RATE;
    if (Number.isFinite(drift)) {
      if (materials.curr.map) {
        materials.curr.map.offset.x = drift;
      }
      if (materials.prev.map) {
        materials.prev.map.offset.x = drift;
      }
    }
  });

  return (
    <group>
      <mesh
        ref={prevMesh}
        geometry={sphereGeometry}
        material={materials.prev}
        renderOrder={-2}
        frustumCulled={false}
      />
      <mesh
        geometry={sphereGeometry}
        material={materials.curr}
        renderOrder={-1}
        frustumCulled={false}
      />
    </group>
  );
}
