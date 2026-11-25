import * as THREE from "three";
import { loadAssetUrl, assetMimeForTexture } from "./asset-loader";

const OCEAN_TOP = "#0A1830";
const OCEAN_BOTTOM = "#12365F";
const LAND = "#2E7D5B";
const LAND_HIGHLIGHT = "#3E9B70";
const GRID_CYAN = "rgba(126, 214, 228, 0.09)";

const MOON_BASE = "#9AA3AD";
const MOON_CRATER = "#3C424C";
const MOON_RIM = "#DCE0E6";

const LCG_A = 1664525;
const LCG_C = 1013904223;
const LCG_M = 4294967296;

function get2dContext(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d");
}

function textureFrom(canvas: HTMLCanvasElement, wrapS: THREE.Wrapping | null): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (wrapS !== null) {
    texture.wrapS = wrapS;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  texture.needsUpdate = true;
  return texture;
}

export function makeEarthTexture(): THREE.CanvasTexture | null {
  const ctx = get2dContext(1024, 512);
  if (!ctx) {
    return null;
  }

  let seed = 0x5EED1;
  const rnd = (): number => {
    seed = (LCG_A * seed + LCG_C) >>> 0;
    return seed / LCG_M;
  };
  const range = (min: number, max: number): number => min + rnd() * (max - min);

  const ocean = ctx.createLinearGradient(0, 0, 0, 512);
  ocean.addColorStop(0, OCEAN_TOP);
  ocean.addColorStop(0.5, "#0E2749");
  ocean.addColorStop(1, OCEAN_BOTTOM);
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 1024, 512);

  const drawBlob = (cx: number, cy: number, radius: number): void => {
    const lobes = 5 + Math.floor(rnd() * 5);
    for (let i = 0; i < lobes; i += 1) {
      const angle = range(0, Math.PI * 2);
      const dist = range(0, radius * 0.75);
      const lobeR = range(radius * 0.35, radius * 0.7);
      const lx = cx + Math.cos(angle) * dist;
      const ly = cy + Math.sin(angle) * dist * 0.7;
      ctx.fillStyle = LAND;
      ctx.beginPath();
      ctx.arc(lx, ly, lobeR, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 3; i += 1) {
      const angle = range(0, Math.PI * 2);
      const dist = range(0, radius * 0.5);
      ctx.fillStyle = LAND_HIGHLIGHT;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(angle) * dist,
        cy + Math.sin(angle) * dist * 0.7,
        range(radius * 0.18, radius * 0.4),
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  };

  for (let i = 0; i < 12; i += 1) {
    const cx = range(40, 1024);
    const cy = range(80, 432);
    const radius = range(38, 104);
    for (const dx of [-1024, 0, 1024]) {
      drawBlob(cx + dx, cy, radius);
    }
  }

  const north = ctx.createLinearGradient(0, 0, 0, 78);
  north.addColorStop(0, "rgba(255, 255, 255, 0.96)");
  north.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = north;
  ctx.fillRect(0, 0, 1024, 78);

  const south = ctx.createLinearGradient(0, 512, 0, 434);
  south.addColorStop(0, "rgba(255, 255, 255, 0.96)");
  south.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = south;
  ctx.fillRect(0, 434, 1024, 78);

  ctx.strokeStyle = GRID_CYAN;
  ctx.lineWidth = 1;
  for (let i = 1; i < 12; i += 1) {
    const x = (i * 1024) / 12;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i += 1) {
    const y = (i * 512) / 8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  return textureFrom(ctx.canvas, THREE.RepeatWrapping);
}

export function makeMoonTexture(): THREE.CanvasTexture | null {
  const ctx = get2dContext(512, 256);
  if (!ctx) {
    return null;
  }

  let seed = 0xB00B1;
  const rnd = (): number => {
    seed = (LCG_A * seed + LCG_C) >>> 0;
    return seed / LCG_M;
  };
  const range = (min: number, max: number): number => min + rnd() * (max - min);

  ctx.fillStyle = MOON_BASE;
  ctx.fillRect(0, 0, 512, 256);

  const shade = ctx.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, "rgba(255, 255, 255, 0.10)");
  shade.addColorStop(1, "rgba(0, 0, 0, 0.18)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 90; i += 1) {
    const cx = range(6, 506);
    const cy = range(6, 250);
    const radius = range(2.5, 17);

    ctx.strokeStyle = MOON_RIM;
    ctx.lineWidth = Math.max(1, radius * 0.28);
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.7;
    ctx.fillStyle = MOON_CRATER;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.82, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.35;
    ctx.fillStyle = MOON_RIM;
    ctx.beginPath();
    ctx.arc(cx - radius * 0.3, cy - radius * 0.3, radius * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
  }

  return textureFrom(ctx.canvas, null);
}

export function makeGlowTexture(inner: string, mid: string, outer: string): THREE.CanvasTexture | null {
  const ctx = get2dContext(128, 128);
  if (!ctx) {
    return null;
  }

  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.35, mid);
  gradient.addColorStop(0.7, outer);
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  return textureFrom(ctx.canvas, null);
}

export interface TextureRecord {
  texture: THREE.Texture;
  loaded: boolean;
}

export class TextureManager {
  private cache: Map<string, TextureRecord>;
  private loader: THREE.TextureLoader;

  constructor() {
    this.cache = new Map<string, TextureRecord>();
    this.loader = new THREE.TextureLoader();
  }

  get(key: string, fallback: () => THREE.Texture | null): THREE.Texture {
    const cached = this.cache.get(key);
    if (cached) {
      return cached.texture;
    }

    const fallbackTexture = fallback() ?? new THREE.Texture();
    const record: TextureRecord = { texture: fallbackTexture, loaded: false };
    this.cache.set(key, record);

    loadAssetUrl(key, assetMimeForTexture(key))
      .then((assetUrl) => {
        this.loader.load(
          assetUrl,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            const entry = this.cache.get(key);
            if (entry) {
              entry.texture.dispose();
              entry.texture.image = texture.image;
              entry.texture.needsUpdate = true;
              entry.loaded = true;
            }
            texture.dispose();
          },
          undefined,
          () => { /* keep procedural fallback */ },
        );
      })
      .catch(() => { /* keep procedural fallback */ });

    return fallbackTexture;
  }

  clear(): void {
    for (const record of this.cache.values()) {
      record.texture.dispose();
    }
    this.cache.clear();
  }
}

export function disposeTextureManagerCache(manager: TextureManager): void {
  manager.clear();
}
