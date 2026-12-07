# Void Chaser Design System

## Aesthetic Direction

Hybrid JARVIS + Astrodither cyberpunk space telemetry:
- **Normal flight**: Unified Precision Frame glass panels (`2px` radius, crisp `1px` cyan perimeter, L-bracket corner ticks, uniform micro-dither tint) with tabular telemetry readouts.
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

## Geometry, CTAs & Cursor

- **Unified Precision Frame**: Every modal, dropdown, and HUD card uses `border-radius: 2px`, `rgba(6, 11, 22, 0.9)` glass, `--vc-frame-ticks` L-bracket corners, and `--vc-dither-bg` texture (no clipped diagonal borders).
- **Tactical Rail CTAs**: Sharp `2px` buttons with a `3px` solid cyan left rail, subtle inner highlight on hover, keycap badges, and `scale(0.98)` press detent without vertical hover jump.
- **Bracket-Lock Reticle**: Custom cursor renders a 1:1 center diamond and a symmetric 4-corner L-bracket reticle that expands and rotates into lock posture on interactive hover (zero `getBoundingClientRect` box-chasing).
- **Ergonomic Top-Right Layout**: Flight Director drops down directly below the top-right `BEST` score; compact live Bounties sit on the top-left below Crystals/Combo with auto-compact ready-state behavior.

## Accessibility & Graceful Degradation

- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` disables cursor replacement, glitch flashes, scanline tears, and spring transitions, leaving static high-contrast state tints.
- **Coarse Pointer**: Custom `TacticalCursor` activates only on `(hover: hover) and (pointer: fine)` devices.
- **Low-Power Mode**: Glitch and dither overlays run purely in composited CSS/SVG without extra WebGL postprocessing passes.
