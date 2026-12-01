"use client";

// Backdrop is decorative atmosphere; the honesty panel already carries the parade and sky disclaimer.

import { useMemo } from "react";
import * as THREE from "three";

const VOID_COLOR = "#05060F";
const NEBULA_INDIGO = "#241B4A";
const NEBULA_VIOLET = "#4B2E86";
const NEBULA_MAGENTA = "#7A3A78";
const GALAXY_CORE_COLOR = "#D9CCFF";
const GALAXY_ARM_COLOR = "#8E7BD8";
const STAR_WHITE = "#EAF0FF";
const STAR_PALE_BLUE = "#C8D8FF";
const STAR_WARM = "#FFE3C4";

const TEXTURE_WIDTH = 2048;
const TEXTURE_HEIGHT = 1024;
const TEXTURE_SEED = 0x5eed0a5c;
const SPHERE_RADIUS = 12000;
const SPHERE_WIDTH_SEGMENTS = 48;
const SPHERE_HEIGHT_SEGMENTS = 32;

const NEBULA_BLOB_COUNT = 52;
const NEBULA_BRIGHT_CORE_COUNT = 3;
const NEBULA_REACH = 0.42;
const NEBULA_RADIUS_MIN = 80;
const NEBULA_RADIUS_SPAN = 340;
const NEBULA_ALPHA_MIN = 0.04;
const NEBULA_ALPHA_SPAN = 0.08;

const GALAXY_CENTER_X = 0.72;
const GALAXY_CENTER_Y = 0.42;
const GALAXY_DOT_COUNT = 2500;
const GALAXY_ARM_COUNT = 2;
const GALAXY_THETA_MAX = Math.PI * 4;
const GALAXY_R_BASE = 8;
const GALAXY_R_PER_THETA = 14;
const GALAXY_GLOW_RADIUS = 60;
const GALAXY_SQUASH = 0.62;
const GALAXY_TILT = -0.32;

const STAR_COUNT = 1800;

const STAR_WHITE_SHARE = 0.78;
const STAR_BLUE_SHARE = 0.9;

type Rgb = {
  r: number;
  g: number;
  b: number;
};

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

function drawNebula(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number
): void {
  const palette = [hexToRgb(NEBULA_INDIGO), hexToRgb(NEBULA_VIOLET), hexToRgb(NEBULA_MAGENTA)];
  const brightViolet = hexToRgb(NEBULA_VIOLET);
  const brightMagenta = hexToRgb(NEBULA_MAGENTA);

  context.globalCompositeOperation = "lighter";
  for (let i = 0; i < NEBULA_BLOB_COUNT; i += 1) {
    const x = Math.pow(rand(), 1.35) * width * NEBULA_REACH;
    const y = rand() * height;
    const radius = NEBULA_RADIUS_MIN + rand() * NEBULA_RADIUS_SPAN;
    const alpha = NEBULA_ALPHA_MIN + rand() * NEBULA_ALPHA_SPAN;
    const color = palette[Math.floor(rand() * palette.length)];
    paintGlow(context, x, y, radius, color, alpha);
  }
  for (let i = 0; i < NEBULA_BRIGHT_CORE_COUNT; i += 1) {
    const x = Math.pow(rand(), 1.6) * width * 0.34;
    const y = rand() * height;
    const radius = 60 + rand() * 80;
    const color = i % 2 === 0 ? brightViolet : brightMagenta;
    paintGlow(context, x, y, radius, color, 0.2);
  }
  context.globalCompositeOperation = "source-over";
}

function drawSpiralGalaxy(
  context: CanvasRenderingContext2D,
  rand: () => number,
  width: number,
  height: number
): void {
  const centerX = width * GALAXY_CENTER_X;
  const centerY = height * GALAXY_CENTER_Y;
  const core = hexToRgb(GALAXY_CORE_COLOR);
  const arm = hexToRgb(GALAXY_ARM_COLOR);
  const gaussian = makeGaussian(rand);
  const maxRadius = GALAXY_R_BASE + GALAXY_THETA_MAX * GALAXY_R_PER_THETA;
  const cosTilt = Math.cos(GALAXY_TILT);
  const sinTilt = Math.sin(GALAXY_TILT);

  context.globalCompositeOperation = "lighter";

  const glow = context.createRadialGradient(
    centerX,
    centerY,
    0,
    centerX,
    centerY,
    GALAXY_GLOW_RADIUS
  );
  glow.addColorStop(0, rgba(core, 0.5));
  glow.addColorStop(0.35, rgba(core, 0.16));
  glow.addColorStop(1, rgba(core, 0));
  context.fillStyle = glow;
  context.beginPath();
  context.arc(centerX, centerY, GALAXY_GLOW_RADIUS, 0, Math.PI * 2);
  context.fill();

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
    const size = 0.6 + rand() * 1.6;
    context.fillStyle = rgba(color, alpha);
    context.beginPath();
    context.arc(x, y, size / 2, 0, Math.PI * 2);
    context.fill();
  }

  context.globalCompositeOperation = "source-over";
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
  height: number
): void {
  const white = hexToRgb(STAR_WHITE);
  const paleBlue = hexToRgb(STAR_PALE_BLUE);
  const warm = hexToRgb(STAR_WARM);

  for (let i = 0; i < STAR_COUNT; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const radius = (0.5 + rand()) / 2;
    const alpha = 0.25 + rand() * 0.65;
    const roll = rand();
    let color = white;
    if (roll >= STAR_WHITE_SHARE && roll < STAR_BLUE_SHARE) {
      color = paleBlue;
    } else if (roll >= STAR_BLUE_SHARE) {
      color = warm;
    }
    paintStar(context, x, y, radius, color, alpha, width);
  }
}

function buildBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_HEIGHT;
  const context = canvas.getContext("2d");
  if (context) {
    const rand = mulberry32(TEXTURE_SEED);
    context.fillStyle = VOID_COLOR;
    context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
    drawNebula(context, rand, TEXTURE_WIDTH, TEXTURE_HEIGHT);
    drawSpiralGalaxy(context, rand, TEXTURE_WIDTH, TEXTURE_HEIGHT);
    drawStarField(context, rand, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function SpaceBackdrop() {
  const texture = useMemo(() => buildBackdropTexture(), []);

  return (
    <mesh renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[SPHERE_RADIUS, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS]} />
      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}
