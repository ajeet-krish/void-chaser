// Pause state shared by the rig (which freezes the sim while paused) and the shell (which renders the menu); quitting to title unpauses (caller's job). Zero allocation except bounded Set growth; nothing leaves the browser.

let paused = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function isPaused(): boolean {
  return paused;
}

/** Sets pause state; returns the resulting state. */
export function setPaused(next: boolean): boolean {
  if (next === paused) {
    return paused;
  }
  paused = next;
  emit();
  return paused;
}

/** Toggles pause only while a run is flying; otherwise forces unpause. */
export function togglePause(runIsFlying: boolean): boolean {
  if (!runIsFlying) {
    return setPaused(false);
  }
  return setPaused(!paused);
}

export function subscribePause(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
