"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The frame both the task card and the new-card form open in: a real dialog
// (focus moves in and back, Tab stays inside, Escape closes), or in the
// three-column workspace's right column (#840) a named region beside the board,
// ending above the coach's corner so the card's own buttons stay free.
export default function CardDialog({ label, panel, onClose, children }: { label: string; panel: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    (box.current?.querySelector<HTMLElement>("[data-autofocus]") ?? box.current)?.focus();
    const trap = (e: KeyboardEvent) => {
      const d = box.current;
      if (e.key !== "Tab" || !d || panel || document.querySelector("[data-payout-dialog]")) return;
      const items = [...d.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[contenteditable="true"],[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === d)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !d.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      if (opener?.isConnected) opener.focus();
    };
    // Once per opening: the board keys the card, so `panel` never changes for a mounted one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className={panel ? "contents" : "fixed inset-0 z-50 flex items-center justify-center"}>
      {!panel && <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px]" onClick={onClose} />}
      <div
        ref={box}
        role={panel ? "region" : "dialog"}
        aria-modal={panel ? undefined : "true"}
        aria-label={label}
        data-task-frame={panel ? "" : undefined}
        tabIndex={-1}
        className={`relative flex w-full flex-col overflow-clip bg-white outline-none ${panel ? "max-h-[calc(100vh-var(--top,0px)-7rem)] rounded-[24px] border border-[#E2E2E0] focus-visible:ring-2 focus-visible:ring-seagrass" : "mx-2 max-h-[94dvh] max-w-[660px] rounded-[28px] shadow-2xl sm:mx-4 sm:max-h-[90vh]"}`}
      >
        {children}
      </div>
    </div>
  );
}
