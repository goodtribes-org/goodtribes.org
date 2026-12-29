"use client";

import { useSyncExternalStore } from "react";

// What the columns of the three-column workspace (#929) share beyond their
// widths, which are CSS variables on the frame (AsideResizer):
// whether the menu is dragged down to icons, and whether the person has
// closed the support column. The latter is kept in this browser.
export const COLUMN_KEYS = {
  rail: "gt:workspace-menu-2",
  aside: "gt:workspace-support-2",
  closed: "gt:workspace-support-closed",
} as const;

/** The menu as icons only. */
export const RAIL_ICONS = 64;
/** The menu's narrowest width with labels. */
export const RAIL_MIN = 184;
/** Dragged below this a column folds: the menu to icons, the support away. */
export const FOLD_AT = 130;
/** The middle never gets narrower than this. */
export const MIDDLE_MIN = 340;

/** The menu's width for a dragged width: icons, or wide enough for labels. */
export function railWidth(w: number): number {
  if (w < FOLD_AT) return RAIL_ICONS;
  return Math.max(RAIL_MIN, Math.round(w));
}

export function readWidth(key: string): number | null {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function saveWidth(key: string, w: number | null) {
  try {
    if (w === null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(w));
  } catch {
    // Blocked storage: the width lasts until the page is left.
  }
}

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const emit = () => listeners.forEach((l) => l());

let railIcons = false;
export function setRailIcons(next: boolean) {
  if (next === railIcons) return;
  railIcons = next;
  emit();
}
export const useRailIcons = () => useSyncExternalStore(subscribe, () => railIcons, () => false);

let asideClosed: boolean | null = null;
function readClosed() {
  if (asideClosed === null) {
    try {
      asideClosed = localStorage.getItem(COLUMN_KEYS.closed) === "1";
    } catch {
      asideClosed = false;
    }
  }
  return asideClosed;
}
export function setAsideClosed(next: boolean) {
  asideClosed = next;
  try {
    if (next) localStorage.setItem(COLUMN_KEYS.closed, "1");
    else localStorage.removeItem(COLUMN_KEYS.closed);
  } catch {
    // Blocked storage: the choice lasts until the page is left.
  }
  emit();
}
export const useAsideClosed = () => useSyncExternalStore(subscribe, readClosed, () => false);

// Ett projekt, en plats (#1073): the frame's own widths, and the menu folded
// to symbols. The middle's width counts on a large screen (1760 px and up),
// the right column's below it.
export const FRAME = {
  menu: { key: "gt:project-menu-width", cssVar: "--menu-w", start: 236, min: 200, max: 380 },
  middle: { key: "gt:project-middle-width", cssVar: "--mid-w", start: 1064, min: 760, max: 1600 },
  side: { key: "gt:project-side-width", cssVar: "--side-w", start: 340, min: 280, max: 560 },
} as const;
export type FrameColumn = keyof typeof FRAME;

const NARROW_KEY = "gt:project-menu-narrow";
let menuNarrow: boolean | null = null;
export function setMenuNarrow(next: boolean) {
  menuNarrow = next;
  saveWidth(NARROW_KEY, next ? 1 : null);
  emit();
}
export const useMenuNarrow = () => useSyncExternalStore(subscribe, () => (menuNarrow ??= readWidth(NARROW_KEY) === 1), () => false);

// The right column's content that belongs to the page. While there is none,
// the frame's own overview has the column (WorkspaceAside, fallback).
let pageAsides = 0;
export function pageAsideMounted() {
  pageAsides++;
  emit();
  return () => {
    pageAsides--;
    emit();
  };
}
export const useHasPageAside = () => useSyncExternalStore(subscribe, () => pageAsides > 0, () => false);

// A wide room's page read as a list (Uppgifter): it keeps the middle's width,
// so the right column has its own.
let reading = false;
export function setReadingRoom(next: boolean) {
  if (next === reading) return;
  reading = next;
  emit();
}
export const useReadingRoom = () => useSyncExternalStore(subscribe, () => reading, () => false);

/** Asks whatever has the right column to show itself (the menu's Överblick). */
export const OPEN_ASIDE_EVENT = "gt:open-aside";
