"use client";

import { createContext, useContext, type ReactNode } from "react";

// Whether the page is inside the three-column workspace (#840, flag
// arbetsyta-tre-kolumner), for the shared parts of the phase pages that
// look different there: the step's question as the heading, the step's
// tasks in the right column instead of a marker by the title.
const ThreeColumnContext = createContext(false);

export function ThreeColumnMode({ children }: { children: ReactNode }) {
  return <ThreeColumnContext.Provider value>{children}</ThreeColumnContext.Provider>;
}

export function useThreeColumns() {
  return useContext(ThreeColumnContext);
}

// Ett projekt, en plats (#1073): the coach stays in the corner on every
// screen (Niklas, 2026-12-29), so the columns leave it out.
const OnePlaceContext = createContext<{ publishedAt: string | null } | null>(null);

export function OnePlaceMode({ publishedAt, children }: { publishedAt: string | null; children: ReactNode }) {
  return <OnePlaceContext.Provider value={{ publishedAt }}>{children}</OnePlaceContext.Provider>;
}

export function useOnePlace() {
  return useContext(OnePlaceContext) !== null;
}

/** Since when everyone can see the project; null while they can't, undefined outside the one place. */
export function useProjectOpen(): string | null | undefined {
  return useContext(OnePlaceContext)?.publishedAt;
}
