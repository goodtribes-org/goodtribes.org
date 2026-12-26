"use client";

import { useEffect, useSyncExternalStore } from "react";

export type Waiting = { kind: "dream" | "invite"; text: string };

// What the person was on their way to when the two agreements came up. The
// page behind the gate says so itself: only it knows the dream or the invite.
let now: Waiting | null = null;
const listeners = new Set<() => void>();
const set = (w: Waiting | null) => { now = w; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const useWaiting = () => useSyncExternalStore(subscribe, () => now, () => null);

export default function ConsentWaits({ kind, text }: Waiting) {
  useEffect(() => {
    if (!text) return;
    set({ kind, text });
    return () => set(null);
  }, [kind, text]);
  return null;
}
