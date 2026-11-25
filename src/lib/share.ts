import { MissionConfig } from "./types";

const THRUST_MIN = 1500, THRUST_MAX = 6000, PROP_MIN = 20000, PROP_MAX = 200000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const quantize = (v: number, lo: number, hi: number) => Math.round(clamp((v - lo) / (hi - lo) * 255, 0, 255));
const dequantize = (b: number, lo: number, hi: number) => lo + (b / 255) * (hi - lo);

export function encodeConfig(cfg: MissionConfig): string {
  const bytes = [
    clamp(Math.round(cfg[0]), 0, 3),
    quantize(cfg[1], THRUST_MIN, THRUST_MAX),
    quantize(cfg[2], PROP_MIN, PROP_MAX),
    quantize(cfg[3], 0, 90),
    clamp(Math.round(cfg[4]), 0, 1)
  ];
  bytes.push(bytes.reduce((a, b) => a + b, 0) % 251);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeConfig(hash: string): MissionConfig | null {
  try {
    const text = hash.charAt(0) === "#" ? hash.slice(1) : hash;
    if (!text || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
    let b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    if (bin.length !== 6) return null;
    const bytes = Array.from(bin).map(c => c.charCodeAt(0));
    if (bytes.reduce((a, b) => a + b, 0) % 251 !== bytes[5]) return null;
    if (bytes[0] > 3) return null;
    return [
      bytes[0],
      Math.round(dequantize(bytes[1], THRUST_MIN, THRUST_MAX)),
      Math.round(dequantize(bytes[2], PROP_MIN, PROP_MAX)),
      Math.round(dequantize(bytes[3], 0, 90)),
      clamp(Math.round(bytes[4]), 0, 1) as 0 | 1
    ];
  } catch {
    return null;
  }
}
