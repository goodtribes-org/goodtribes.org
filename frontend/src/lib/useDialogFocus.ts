"use client";

import { useEffect, useRef, type RefObject } from "react";

// A real modal dialog for keyboard and screen reader (L4 read-through and
// Codex review, 19 Dec): focus moves into the dialog when it opens, Tab and
// Shift+Tab stay inside it, Escape closes it, and focus goes back to whatever
// opened it. The same pattern as KanbanCardModal (#795).
// beside (#1073): the content stands in the right column, not over the page, so Tab
// goes on out of it, and focus goes back to the row the content belongs to.
// fallback: where focus goes on close when nothing on the page opened the
// dialog (a direct link) or the opener is gone (Codex review, 20 Dec).
export function useDialogFocus(ref: RefObject<HTMLElement | null>, onClose: () => void, fallback?: () => HTMLElement | null, beside = false) {
  // The latest onClose, read on each key, so the listener is added once.
  const close = useRef(onClose);
  const back = useRef(fallback);
  useEffect(() => { close.current = onClose; back.current = fallback; });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const d = ref.current;
      if (!d) return;
      if (e.key === "Escape") { e.preventDefault(); close.current(); return; }
      if (e.key !== "Tab" || beside) return;
      const items = [...d.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[contenteditable="true"],[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === d)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !d.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const row = beside ? back.current?.() : null;
      if (row) row.focus();
      else if (opener?.isConnected) opener.focus();
      else back.current?.()?.focus();
    };
  }, [ref, beside]);
}
