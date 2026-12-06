// Graphics quality store shared by SolarSystemCanvas and VoidChaserApp Pause/Settings.
// Persists "standard" or "low-power" under localStorage and falls back safely.

export type GraphicsMode = "standard" | "low-power";

const GRAPHICS_STORAGE_KEY = "void-chaser:graphics";
const DEFAULT_MODE: GraphicsMode = "standard";

const listeners = new Set<() => void>();
let currentMode: GraphicsMode = DEFAULT_MODE;
let hydrated = false;

function isValidMode(value: unknown): value is GraphicsMode {
  return value === "standard" || value === "low-power";
}

function hydrate(): void {
  if (hydrated) return;
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (isValidMode(raw)) {
      currentMode = raw;
    }
  } catch {
    // Storage blocked; keep default.
  }
}

function persist(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(GRAPHICS_STORAGE_KEY, currentMode);
  } catch {
    // Storage blocked; keep in memory.
  }
}

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function getGraphicsMode(): GraphicsMode {
  hydrate();
  return currentMode;
}

export function setGraphicsMode(mode: GraphicsMode): void {
  if (!isValidMode(mode)) return;
  hydrate();
  if (currentMode === mode) return;
  currentMode = mode;
  persist();
  emit();
}

export function toggleGraphicsMode(): GraphicsMode {
  const next: GraphicsMode = getGraphicsMode() === "standard" ? "low-power" : "standard";
  setGraphicsMode(next);
  return next;
}

export function subscribeGraphics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function graphicsSnapshot(): GraphicsMode {
  hydrate();
  return currentMode;
}
