// Procedural Web Audio API sound effects, synced to musicSnapshot() volume and mute state.
// Safe no-op in SSR and Node test environments.

import { musicSnapshot } from "./audio";

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const AudioCtor =
    window.AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) {
    return null;
  }
  if (ctx === null) {
    try {
      ctx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function effectiveGain(base: number): number {
  const { volume, muted } = musicSnapshot();
  if (muted || volume <= 0) {
    return 0;
  }
  return base * Math.min(1, Math.max(0, volume));
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationS: number,
  type: OscillatorType,
  gainPeak: number,
  delayS = 0,
): void {
  const gainLevel = effectiveGain(gainPeak);
  if (gainLevel <= 0.0005) {
    return;
  }
  const ac = getContext();
  if (ac === null) {
    return;
  }
  const now = ac.currentTime + delayS;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationS);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainLevel, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationS);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + durationS + 0.02);
}

const CRYSTAL_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];

export function playCrystalSfx(combo: number): void {
  const idx = Math.min(CRYSTAL_SCALE.length - 1, Math.max(0, combo - 1));
  const root = CRYSTAL_SCALE[idx];
  playTone(root, root * 1.25, 0.14, "triangle", 0.14);
}

export function playNearMissSfx(): void {
  const gainLevel = effectiveGain(0.16);
  if (gainLevel <= 0.0005) {
    return;
  }
  const ac = getContext();
  if (ac === null) {
    return;
  }
  if (noiseBuffer === null) {
    const length = Math.floor(ac.sampleRate * 0.2);
    noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.setValueAtTime(3.2, now);
  filter.frequency.setValueAtTime(1600, now);
  filter.frequency.exponentialRampToValueAtTime(240, now + 0.18);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainLevel, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start(now);
  src.stop(now + 0.2);
}

export function playShieldBreakSfx(): void {
  playTone(680, 160, 0.28, "sawtooth", 0.15);
  playTone(420, 110, 0.24, "sine", 0.12, 0.03);
}

export function playHullHitSfx(): void {
  playTone(150, 42, 0.26, "sawtooth", 0.22);
  playTone(95, 36, 0.3, "triangle", 0.18);
}

export function playSlowmoSfx(): void {
  playTone(460, 130, 0.36, "sine", 0.15);
}

export function playRepairSfx(): void {
  playTone(440, 440, 0.11, "sine", 0.12, 0);
  playTone(554.37, 554.37, 0.14, "sine", 0.12, 0.08);
}

export function playGalaxyWarpSfx(): void {
  playTone(110, 520, 0.45, "sine", 0.13);
  playTone(220, 880, 0.35, "triangle", 0.08, 0.06);
}

export function playBountyCompleteSfx(): void {
  playTone(523.25, 523.25, 0.1, "triangle", 0.13, 0);
  playTone(659.25, 659.25, 0.1, "triangle", 0.13, 0.08);
  playTone(783.99, 1046.5, 0.18, "triangle", 0.15, 0.16);
}

/** Soft 18ms telemetry tick for button/tab hover. */
export function playUiHoverSfx(): void {
  playTone(1180, 1320, 0.018, "sine", 0.025);
}

/** Snappy 35ms tactile detent for button clicks and ship cycling. */
export function playUiClickSfx(): void {
  playTone(620, 340, 0.035, "triangle", 0.06);
}

/** Ascending or descending 45ms blip for toggles and modals. */
export function playUiToggleSfx(on: boolean): void {
  if (on) {
    playTone(460, 740, 0.045, "triangle", 0.05);
  } else {
    playTone(640, 380, 0.045, "triangle", 0.05);
  }
}

/** High-Q 90ms digital static burst layered onto obstacle impacts. */
export function playGlitchBurstSfx(): void {
  const gainLevel = effectiveGain(0.14);
  if (gainLevel <= 0.0005) {
    return;
  }
  const ac = getContext();
  if (ac === null) {
    return;
  }
  if (noiseBuffer === null) {
    const length = Math.floor(ac.sampleRate * 0.2);
    noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.setValueAtTime(5.4, now);
  filter.frequency.setValueAtTime(2400, now);
  filter.frequency.exponentialRampToValueAtTime(420, now + 0.09);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainLevel, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start(now);
  src.stop(now + 0.095);
}
