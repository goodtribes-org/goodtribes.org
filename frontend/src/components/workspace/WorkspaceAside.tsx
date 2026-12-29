"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Lightbulb, PanelRight, X } from "lucide-react";
import { OPEN_ASIDE_EVENT, pageAsideMounted, setAsideClosed, useAsideClosed, useHasPageAside } from "./columns";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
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
// Lets content in the sheet close it (a button that leads to the middle,
// Codex a5b6dd08). In the wide column there's nothing to close.
const CloseAsideContext = createContext<() => void>(() => {});
export function useCloseAside() {
  return useContext(CloseAsideContext);
}

// stepSupport: the short help beside one step (PhaseStepAside, #929), which
// stays readable in a very wide column instead of filling it.
// openLabel: the narrow screens' button, when "Visa {title}" reads wrong
// ("Visa stöd i steget", Codex 1e30ee99).
// focusOnHash: an element id in the content. Arriving with #<id> opens the
// sheet on narrow screens and moves focus there (a link from elsewhere).
// fallback (#1073): the frame's own overview, which has the column only while
// the page fills it with nothing. Opened from the menu, so it has no button in
// the middle. sheetOnly: never as a column (beside a board, which needs the room).
// columnOnly (#1073): gone where there is no column, for what the middle already has.
// orInline (#1073): without room for the column the content stands where it is in the page.
export default function WorkspaceAside({ title, openLabel, focusOnHash, stepSupport, fallback = false, sheetOnly = false, orInline = false, columnOnly = false, children }: { title: string; openLabel?: string; stepSupport?: boolean; focusOnHash?: string; fallback?: boolean; sheetOnly?: boolean; orInline?: boolean; columnOnly?: boolean; children: ReactNode }) {
  const t = useTranslations("WorkspaceAside");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [openerSlot, setOpenerSlot] = useState<HTMLElement | null>(null);
  const [isWide, setWide] = useState(false);
  // Closed by the person: the column goes and the "Visa …" button comes, in a
  // wide window too.
  const closed = useAsideClosed();
  const wide = isWide && !closed && !sheetOnly;
  const hasPageAside = useHasPageAside();
  useEffect(() => (fallback || (columnOnly && !wide) ? undefined : pageAsideMounted()), [fallback, columnOnly, wide]);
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

  // The menu's Överblick. The column that was closed comes back; otherwise the sheet opens.
  const quiet = (fallback && hasPageAside) || (columnOnly && !wide);
  const inline = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (quiet) return;
    const show = () => {
      if (isWide && !sheetOnly) setAsideClosed(false);
      else if (!orInline) setOpen(true);
      else {
        inline.current?.scrollIntoView({ block: "start" });
        inline.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener(OPEN_ASIDE_EVENT, show);
    return () => window.removeEventListener(OPEN_ASIDE_EVENT, show);
  }, [quiet, isWide, sheetOnly, orInline]);

  // Arriving with #<focusOnHash>: open the sheet (narrow) and focus the target
  // once it's there (after the sheet has taken focus itself). A plain
  // arrival leaves the sheet closed.
  const [hashTarget, setHashTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!slot || !focusOnHash || window.location.hash !== `#${focusOnHash}`) return;
    setHashTarget(focusOnHash);
    if (window.matchMedia(WIDE).matches) setAsideClosed(false);
    else setOpen(true);
  }, [slot, focusOnHash]);
  useEffect(() => {
    if (!hashTarget || (!wide && !open)) return;
    let tries = 0;
    const id = window.setInterval(() => {
      const el = document.getElementById(hashTarget);
      if (el || ++tries > 20) {
        window.clearInterval(id);
        el?.scrollIntoView({ block: "start" });
        el?.focus();
        setHashTarget(null);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [hashTarget, wide, open]);

  // Before the browser knows how wide it is, a wide window leaves the place empty.
  if (!slot) return orInline ? <div className="xl:hidden">{children}</div> : null;
  if (quiet) return null;
  if (orInline && !wide) return <div ref={inline} tabIndex={-1} role="group" aria-label={title} className="scroll-mt-28 outline-none">{children}</div>;

  const body = (
    <section aria-label={title} data-step-support={stepSupport ? "" : undefined} className={stepSupport ? "flex max-w-[520px] flex-col gap-5 xl:min-h-full" : "flex flex-col gap-3 xl:min-h-full"}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} tabIndex={-1} className={`${newHomeDisplayFont.className} text-[26px] font-extrabold leading-tight tracking-tight text-dark-slate outline-none`}>{title}</h2>
        {wide && (
          <button
            type="button"
            data-aside-close
            onClick={() => setAsideClosed(true)}
            aria-label={t("hide", { title })}
            className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-dark-slate/70 hover:bg-white hover:text-dark-slate"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        )}
      </div>
      {children}
    </section>
  );

  if (wide) return createPortal(body, slot);
  const close = () => setOpen(false);

  const sheet = open && createPortal(<Sheet title={title} onClose={close} closeLabel={t("close")}><CloseAsideContext.Provider value={close}>{body}</CloseAsideContext.Provider></Sheet>, document.body);
  if (fallback) return sheet || null;

  const opener = (
    <div className="flex justify-end">
      <button
        type="button"
        data-aside-opener
        onClick={() => {
          if (!isWide) return setOpen(true);
          // Focus follows into the column when it's back.
          focusInside.current = true;
          setAsideClosed(false);
        }}
        className="inline-flex items-center gap-2 rounded-full border border-dark-slate/15 bg-white px-3.5 py-1.5 text-sm font-medium text-dark-slate hover:border-seagrass"
      >
        {stepSupport ? <Lightbulb aria-hidden className="h-4 w-4 text-action" strokeWidth={2} /> : <PanelRight aria-hidden className="h-4 w-4" strokeWidth={2} />}
        {openLabel ?? t("show", { title })}
      </button>
      {sheet}
    </div>
  );
  return openerSlot ? createPortal(opener, openerSlot) : opener;
}

function Sheet({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, onClose, () => document.querySelector<HTMLElement>("[data-aside-opener]"));
  // The sheet hangs on the page itself, so the project's color comes along.
  const [color] = useState(() => {
    const frame = document.querySelector("[data-one]");
    const of = frame && getComputedStyle(frame);
    return of ? ({ "--c": of.getPropertyValue("--c"), "--t": of.getPropertyValue("--t") } as React.CSSProperties) : undefined;
  });
  return (
    <div className="fixed inset-0 z-[10000] flex justify-end bg-dark-slate/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        data-aside-sheet
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={color}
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
  const closed = useAsideClosed();
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const update = () => setSlot(mq.matches ? document.getElementById(WORKSPACE_ASIDE_ID) : null);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  // Closed by the person: the caller's own dialog, never a hidden column.
  return closed ? null : slot;
}
