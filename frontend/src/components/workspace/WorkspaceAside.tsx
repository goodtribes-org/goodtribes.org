"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { PanelRight, X } from "lucide-react";
import { useDialogFocus } from "@/lib/useDialogFocus";

// The right column of the three-column workspace (#840). Empty in the
// layout (and then hidden), filled by a page that has something supporting
// the work in the middle. Exists only with the flag arbetsyta-tre-kolumner.
export const WORKSPACE_ASIDE_ID = "workspace-aside";
// Where the "Visa …" button goes on narrower screens: at the top of the
// middle, under the tabs, so the support is a tap away instead of under the
// whole page (phone test, 2026-12-20).
export const WORKSPACE_ASIDE_OPENER_ID = "workspace-aside-opener";
// The same breakpoint as the column's own xl:block.
const WIDE = "(min-width: 1280px)";

/**
 * What supports the work in the middle column: in the right column on wide
 * screens, behind a "Visa …" button as a sheet on narrower ones. Renders
 * nothing when the layout has no right column (flag off), so a page can
 * always include it.
 */
// openLabel: the narrow screens' button, when "Visa {title}" reads wrong
// ("Visa stöd i steget", Codex 1e30ee99).
export default function WorkspaceAside({ title, openLabel, children }: { title: string; openLabel?: string; children: ReactNode }) {
  const t = useTranslations("WorkspaceAside");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [openerSlot, setOpenerSlot] = useState<HTMLElement | null>(null);
  const [wide, setWide] = useState(false);
  const [open, setOpen] = useState(false);
  // Whether focus is in the supporting content (the column or the sheet), so
  // it can follow when the window crosses the breakpoint (Codex, #840).
  const focusInside = useRef(false);
  const headingId = `aside-heading-${title.replace(/\W+/g, "-").toLowerCase()}`;

  useEffect(() => {
    setSlot(document.getElementById(WORKSPACE_ASIDE_ID));
    setOpenerSlot(document.getElementById(WORKSPACE_ASIDE_OPENER_ID));
    const mq = window.matchMedia(WIDE);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const track = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      focusInside.current = !!el?.closest?.(`#${WORKSPACE_ASIDE_ID}, [data-aside-sheet]`);
    };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, []);
  useEffect(() => {
    if (wide) setOpen(false);
    if (!focusInside.current) return;
    // Wider: to the column's heading. Narrower: to the "Visa …" button.
    const id = requestAnimationFrame(() => {
      const target = wide
        ? document.getElementById(headingId)
        : document.querySelector<HTMLElement>("[data-aside-opener]");
      target?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [wide, headingId]);

  if (!slot) return null;

  const body = (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 id={headingId} tabIndex={-1} className="text-lg font-semibold tracking-tight text-dark-slate outline-none">{title}</h2>
      {children}
    </section>
  );

  if (wide) return createPortal(body, slot);

  const opener = (
    <div className="flex justify-end">
      <button
        type="button"
        data-aside-opener
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border border-dark-slate/15 bg-white px-3.5 py-1.5 text-sm font-medium text-dark-slate hover:border-seagrass"
      >
        <PanelRight aria-hidden className="h-4 w-4" strokeWidth={2} />
        {openLabel ?? t("show", { title })}
      </button>
      {open && createPortal(<Sheet title={title} onClose={() => setOpen(false)} closeLabel={t("close")}>{body}</Sheet>, document.body)}
    </div>
  );
  return openerSlot ? createPortal(opener, openerSlot) : opener;
}

function Sheet({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, onClose, () => document.querySelector<HTMLElement>("[data-aside-opener]"));
  return (
    <div className="fixed inset-0 z-[10000] flex justify-end bg-dark-slate/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        data-aside-sheet
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative h-full w-full max-w-xl overflow-y-auto bg-[#FBFBF9] p-4 pt-12 shadow-xl outline-none sm:p-6 sm:pt-14"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-dark-slate/60 hover:bg-dark-slate/[0.06] hover:text-dark-slate"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
        {children}
      </div>
    </div>
  );
}

/**
 * The right column to portal into, when the page is in the three-column
 * workspace and the window is wide enough to show it; null otherwise (the
 * caller then uses its own dialog). For pages whose supporting content
 * comes and goes, like the board's chosen card (#840).
 */
export function useWideAsideSlot(): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const update = () => setSlot(mq.matches ? document.getElementById(WORKSPACE_ASIDE_ID) : null);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return slot;
}
