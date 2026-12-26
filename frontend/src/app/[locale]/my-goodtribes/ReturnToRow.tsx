"use client";

import { useEffect } from "react";

// Back from a card (#kort-<id>, #753): the row of that card gets focus and is
// scrolled into view, so a keyboard or screen reader user goes on where they
// left off. A card that is no longer theirs has no row: then nothing moves.
export default function ReturnToRow() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id.startsWith("kort-")) return;
    const row = document.getElementById(id);
    const link = row?.querySelector<HTMLElement>("a");
    if (!row || !link) return;
    // It may lie past the first rows, behind "Visa fler" (#988).
    const fold = row.closest("details");
    if (fold) fold.open = true;
    row.scrollIntoView({ block: "center" });
    link.focus({ preventScroll: true });
  }, []);
  return null;
}
