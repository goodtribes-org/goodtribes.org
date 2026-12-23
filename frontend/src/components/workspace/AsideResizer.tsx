"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { COLUMN_KEYS, FOLD_AT, MIDDLE_MIN, RAIL_ICONS, RAIL_MIN, railWidth, readWidth, saveWidth, setAsideClosed, setRailIcons } from "./columns";

// The handles of the three-column workspace (#840, #929): between the menu
// and the middle ("left") and between the middle and the right column
// ("right"). Drag one as far as the window allows, or focus it and use the
// arrow keys (16 px, 64 px with Shift), Home/End for the narrowest/widest,
// Enter or a double click to go back to the default. The menu folds to icons
// when it's dragged almost shut, and a support column that can be closed
// closes. Each width is kept in localStorage and set as a CSS variable on
// the frame (--rail-w / --aside-w), which the column reads.
const STEP = 16;
const BIG_STEP = 64;

const SIDES = {
  left: { key: COLUMN_KEYS.rail, cssVar: "--rail-w", min: RAIL_ICONS, max: 600, label: "resizeMenu" },
  right: { key: COLUMN_KEYS.aside, cssVar: "--aside-w", min: 200, max: 4000, label: "resize" },
} as const;

export default function AsideResizer({ side = "right" }: { side?: "left" | "right" }) {
  const t = useTranslations("WorkspaceAside");
  const cfg = SIDES[side];
  const ref = useRef<HTMLDivElement>(null);
  const [max, setMax] = useState<number>(cfg.max);
  // The column's real width, kept current by a ResizeObserver, so the value
  // read out is what's on screen (Codex, #840).
  const [shown, setShown] = useState<number | null>(null);
  // The width the person chose; restored whenever there's room again.
  const desired = useRef<number | null>(null);
  // Read out by screen readers after a key press or a finished drag.
  const [announce, setAnnounce] = useState("");
  // The live region is portalled to <body> after hydration, so the server's
  // and the browser's first render match.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The column this handle sizes, and the middle column.
  const column = useCallback(
    () => (side === "left" ? ref.current?.previousElementSibling : ref.current?.nextElementSibling) as HTMLElement | null,
    [side],
  );
  const middle = useCallback(
    () => (side === "left" ? ref.current?.nextElementSibling : ref.current?.previousElementSibling) as HTMLElement | null,
    [side],
  );
  const columnWidth = useCallback(() => column()?.getBoundingClientRect().width ?? cfg.min, [column, cfg.min]);

  // The widest this column may be: the middle keeps at least MIDDLE_MIN.
  const measureMax = useCallback(() => {
    const m = middle();
    if (!m) return cfg.max;
    const room = columnWidth() + m.getBoundingClientRect().width - MIDDLE_MIN;
    const value = Math.max(cfg.min, Math.min(cfg.max, Math.floor(room)));
    setMax(value);
    return value;
  }, [middle, columnWidth, cfg.min, cfg.max]);

  /** False when the column closed instead of getting a width. */
  const apply = useCallback(
    (w: number | null, save = true): boolean => {
      const f = ref.current?.closest<HTMLElement>("[data-three-col]");
      if (!f) return true;
      if (side === "right" && w !== null && w < FOLD_AT && column()?.querySelector("[data-aside-close]")) {
        setAsideClosed(true);
        return false;
      }
      const next = w === null ? null : Math.round(Math.min(Math.max(side === "left" ? railWidth(w) : w, cfg.min), measureMax()));
      if (next === null) f.style.removeProperty(cfg.cssVar);
      else f.style.setProperty(cfg.cssVar, `${next}px`);
      if (side === "left") setRailIcons(next !== null && next < RAIL_MIN);
      if (save) {
        desired.current = next;
        saveWidth(cfg.key, next);
      }
      return true;
    },
    [cfg, side, column, measureMax],
  );

  // The saved width, adjusted (not saved) if the window is now narrower.
  useEffect(() => {
    desired.current = readWidth(cfg.key);
    const settle = () => {
      if (desired.current !== null && columnWidth() > 0) apply(Math.max(desired.current, side === "right" ? cfg.min : 0), false);
      else measureMax();
    };
    settle();
    // A narrower window shrinks the column for now; a wider one gives the
    // person's own choice back.
    window.addEventListener("resize", settle);
    // Follow what's on screen: the column filling, the other handle moving.
    let was = columnWidth();
    const ro = new ResizeObserver(() => {
      const now = columnWidth();
      setShown(Math.round(now));
      // The column was empty or closed until now: its saved width applies.
      if (was === 0 && now > 0) settle();
      else measureMax();
      was = now;
    });
    const col = column();
    const mid = middle();
    if (col) ro.observe(col);
    if (mid) ro.observe(mid);
    return () => {
      window.removeEventListener("resize", settle);
      ro.disconnect();
    };
  }, [apply, measureMax, cfg, side, column, middle, columnWidth]);
  // Leaving the workspace: the next frame starts from its own saved width.
  useEffect(() => () => void (side === "left" && setRailIcons(false)), [side]);

  const say = (w: number) => setAnnounce(t("resizeValue", { width: w }));

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = ref.current!;
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startWidth = columnWidth();
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const stop = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", stop);
    };
    const move = (ev: PointerEvent) => {
      const by = (ev.clientX - startX) * (side === "left" ? 1 : -1);
      if (by !== 0 && !apply(startWidth + by)) stop();
    };
    const up = () => {
      say(Math.round(columnWidth()));
      stop();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", stop);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? BIG_STEP : STEP;
    // The arrow moves the handle: right widens the menu, left widens the right column.
    const wider = side === "left" ? "ArrowRight" : "ArrowLeft";
    const narrower = side === "left" ? "ArrowLeft" : "ArrowRight";
    const now = columnWidth();
    if (e.key === wider) apply(side === "left" && now < RAIL_MIN ? RAIL_MIN : now + step);
    // One step below the narrowest folds the column.
    else if (e.key === narrower) apply(now <= (side === "left" ? RAIL_MIN : cfg.min) ? 0 : Math.max(now - step, side === "left" ? RAIL_MIN : cfg.min));
    else if (e.key === "Home") apply(cfg.min);
    else if (e.key === "End") apply(measureMax());
    else if (e.key === "Enter") apply(null);
    else return;
    e.preventDefault();
    requestAnimationFrame(() => say(Math.round(columnWidth())));
  }

  const now = Math.min(shown ?? cfg.min, max);
  return (
    <>
      <div
        ref={ref}
        data-aside-resizer={side === "right" ? "" : undefined}
        data-rail-resizer={side === "left" ? "" : undefined}
        role="separator"
        aria-orientation="vertical"
        aria-label={t(cfg.label)}
        aria-valuemin={cfg.min}
        aria-valuemax={max}
        aria-valuenow={now}
        aria-valuetext={t("resizeValue", { width: now })}
        title={t("resizeHint")}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onDoubleClick={() => apply(null)}
        className={`group relative z-30 -mx-2.5 hidden w-5 shrink-0 cursor-col-resize touch-none select-none self-stretch outline-none ${
          side === "left" ? "lg:block" : "xl:block"
        }`}
      >
        {/* As tall as the column's own content area, so the line stops above the figures. */}
        <span aria-hidden className="sticky top-[var(--top,0px)] flex h-[var(--column-h,100vh)] items-center justify-center">
          <span className="absolute inset-y-0 w-[3px] bg-[#C5D6E2] transition-colors group-hover:bg-action group-focus-visible:bg-action group-active:bg-action" />
          <span className="relative h-10 w-1.5 rounded-full bg-[#8FA3B0] ring-2 ring-white transition-colors group-hover:bg-action group-focus-visible:bg-action group-active:bg-action" />
        </span>
      </div>
      {mounted && createPortal(<span aria-live="polite" className="sr-only">{announce}</span>, document.body)}
    </>
  );
}
