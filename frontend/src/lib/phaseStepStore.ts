"use client";

import { useSyncExternalStore } from "react";

// The step a phase page shows in the middle (PhaseSteps), shared with the
// right column (DreamCanvasAside, PhaseStepAside), so both always show the
// same step (Codex, 1e30ee99): without ?step= the middle stays on the step it
// opened on while the column used to follow the first open step.
let current: string | null = null;
const listeners = new Set<() => void>();

export function setPhaseStep(key: string | null) {
  if (key === current) return;
  current = key;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The step in the middle, or `fallback` until PhaseSteps has said. */
export function usePhaseStep(fallback: string | null): string | null {
  const key = useSyncExternalStore(subscribe, () => current, () => null);
  return key ?? fallback;
}
