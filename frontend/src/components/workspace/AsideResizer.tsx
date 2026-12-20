"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";

// The handles of the three-column workspace (#840): between the menu and
// the middle ("left") and between the middle and the right column
// ("right"), as Codex specified and Niklas asked (2026-12-20). Drag one,
// or focus it and use the arrow keys (10 px, 40 px with Shift), Home/End
// for the narrowest/widest, Enter or a double click to go back to the
// default. Each width is kept in localStorage and set as a CSS variable
// on the three-column frame (--rail-w / --aside-w), which the column reads.
const STEP = 10;
const BIG_STEP = 40;
// Room for a step's large title and its ‹ › arrows (the Idé page).
const MIDDLE_MIN = 560;

const SIDES = {
  left: { key: "gt:workspace-rail-width", cssVar: "--rail-w", min: 200, max: 420, label: "resizeMenu" },
  right: { key: "gt:workspace-aside-width", cssVar: "--aside-w", min: 320, max: 1200, label: "resize" },
} as const;

function frame(el: HTMLElement | null) {
  return el?.closest<HTMLElement>("[data-three-col]") ?? null;
}

export default function AsideResizer({ side = "right" }: { side?: "left" | "right" }) {
  const t = useTranslations("WorkspaceAside");
  const cfg = SIDES[side];
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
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

  const apply = useCallback(
    (w: number | null, save = true) => {
      const f = frame(ref.current);
      if (!f) return;
      if (w === null) {
        f.style.removeProperty(cfg.cssVar);
        setWidth(null);
        if (save) {
          desired.current = null;
          try { localStorage.removeItem(cfg.key); } catch {}
        }
        return;
      }
      const clamped = Math.round(Math.min(Math.max(w, cfg.min), measureMax()));
      f.style.setProperty(cfg.cssVar, `${clamped}px`);
      setWidth(clamped);
      if (save) {
        desired.current = clamped;
        try { localStorage.setItem(cfg.key, String(clamped)); } catch {}
      }
    },
    [cfg, measureMax],
  );

  // The saved width, adjusted (not saved) if the window is now narrower.
  useEffect(() => {
    let saved: number | null = null;
    try {
      const raw = localStorage.getItem(cfg.key);
      saved = raw ? Number(raw) : null;
    } catch {}
    if (saved && Number.isFinite(saved)) {
      desired.current = saved;
      apply(saved, false);
    } else measureMax();
    // A narrower window shrinks the column for now; a wider one gives the
    // person's own choice back.
    const onResize = () => {
      if (desired.current !== null) apply(desired.current, false);
      else measureMax();
    };
    window.addEventListener("resize", onResize);
    // Follow what's on screen: the column filling, the other handle moving.
    const ro = new ResizeObserver(() => {
      setShown(Math.round(columnWidth()));
      measureMax();
    });
    const col = column();
    const mid = middle();
    if (col) ro.observe(col);
    if (mid) ro.observe(mid);
    return () => {
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [apply, measureMax, cfg, column, middle, columnWidth]);

  const say = (w: number) => setAnnounce(t("resizeValue", { width: w }));

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = ref.current!;
    el.setPointerCapture(e.pointerId);
    const f = frame(el)?.getBoundingClientRect();
    const edge = side === "left" ? (f?.left ?? 0) : (f?.right ?? window.innerWidth);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (ev: PointerEvent) => apply(side === "left" ? ev.clientX - edge : edge - ev.clientX);
    const up = () => {
      say(Math.round(columnWidth()));
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? BIG_STEP : STEP;
    // The arrow moves the handle: right widens the menu, left widens the right column.
    const wider = side === "left" ? "ArrowRight" : "ArrowLeft";
    const narrower = side === "left" ? "ArrowLeft" : "ArrowRight";
    if (e.key === wider) apply(columnWidth() + step);
    else if (e.key === narrower) apply(columnWidth() - step);
    else if (e.key === "Home") apply(cfg.min);
    else if (e.key === "End") apply(measureMax());
    else if (e.key === "Enter") apply(null);
    else return;
    e.preventDefault();
    requestAnimationFrame(() => say(Math.round(columnWidth())));
  }

  const now = Math.min(shown ?? width ?? cfg.min, max);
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
      className={`group relative z-10 hidden w-2 shrink-0 cursor-col-resize touch-none self-stretch outline-none ${
        side === "left" ? "-ml-1 -mr-1 lg:block" : "-mr-1 xl:block"
      }`}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors group-hover:w-[3px] group-hover:bg-seagrass/50 group-focus-visible:w-[3px] group-focus-visible:bg-seagrass"
      />
      <span
        aria-hidden
        className="sticky top-1/2 mx-auto mt-[45vh] block h-10 w-1.5 rounded-full bg-dark-slate/15 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </div>
    {mounted && createPortal(<span aria-live="polite" className="sr-only">{announce}</span>, document.body)}
    </>
  );
}
