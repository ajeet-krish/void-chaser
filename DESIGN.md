# Void Chaser Design System

## Aesthetic Direction

Hybrid JARVIS + Astrodither cyberpunk space telemetry:
- **Normal flight**: Crisp holographic telemetry, chamfered glass surfaces, precision ticks, high-contrast tabular readouts.
- **Impact, warp, and critical alerts**: Ordered Bayer 4x4 dither textures, 60ms simulation hitstop, 1-frame high-contrast dither impact flash, RGB chromatic split, and horizontal scanline tear.

## Typography

Loaded via stylesheet link in `app/layout.tsx` with system fallback stacks:
- **Display & Counters (`--font-display`)**: `Oxanium` (weights 500, 600, 700) for logotypes, modal titles, buttons, and high-frequency telemetry counters.
- **Telemetry & Logs (`--font-mono`)**: `Kode Mono` (weights 400, 500, 600, 700) for micro-labels, data tables, Flight Director logs, and keycap badges.

## Color Tokens

- `--void`: `#050812` (deep space canvas)
- `--vc-cyan`: `#59e0ff` (primary telemetry & interactive focus)
- `--vc-ice`: `#92d1e6` (secondary reticle & ticker accent)
- `--vc-crimson`: `#ff3b5c` (critical hull alert, damage glitch, signal lost)
- `--vc-amber`: `#ffb43c` (near-miss graze, S-rank, warning state)
- `--vc-gold`: `#ffd84d` (crystals & combo multiplier)
- `--vc-green`: `#50fa7b` (repair, completed bounties, A-rank)
- `--vc-purple`: `#b06aff` (slow-motion time dilation)
- `--vc-ink`: `#f2f6ff` (primary text)
- `--vc-muted`: `#8a94a6` (secondary labels)

## Geometry & Motion

- **Chamfered Silhouettes**: `--vc-chamfer-sm` (6px bevel) and `--vc-chamfer-md` (10px bevel) clip-paths replace soft pill/rounded cards for tactical hardware feel.
- **Snappy Easing**: `--vc-ease-snap: cubic-bezier(0.22, 1, 0.36, 1)` for modal entrances, tab indicators, and button recoil (`scale(0.97)` on active press).
- **Obstacle Contact Layering**: 60ms hitstop freeze (`src/game/feedback.ts`), 1-frame dither impact flash, 280ms RGB tear, camera trauma shake, and layered Web Audio SFX (`playHullHitSfx` / `playShieldBreakSfx` + `playGlitchBurstSfx`).

## Accessibility & Graceful Degradation

- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` disables cursor replacement, glitch flashes, scanline tears, and spring transitions, leaving static high-contrast state tints.
- **Coarse Pointer**: Custom `TacticalCursor` activates only on `(hover: hover) and (pointer: fine)` devices.
- **Low-Power Mode**: Glitch and dither overlays run purely in composited CSS/SVG without extra WebGL postprocessing passes.
