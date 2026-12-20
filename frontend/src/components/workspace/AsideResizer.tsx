"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

// The handle between the middle and the right column of the three-column
// workspace (#840, Niklas 2026-12-20). Drag it, or focus it and use the
// arrow keys (10 px, 40 px with Shift), Home/End for the narrowest/widest,
// Enter or a double click to go back to the default. The width is kept in
// localStorage, so it stays the same on the next page. It sets
// --aside-w on the three-column frame, which the right column reads.
const KEY = "gt:workspace-aside-width";
const MIN = 320;
// Room for a step's large title and its ‹ › arrows (the Idé page).
const MIDDLE_MIN = 560;
const STEP = 10;
const BIG_STEP = 40;

function frame(el: HTMLElement | null) {
  return el?.closest<HTMLElement>("[data-three-col]") ?? null;
}

export default function AsideResizer() {
  const t = useTranslations("WorkspaceAside");
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [max, setMax] = useState(900);

  // The widest the right column may be: the middle keeps at least MIDDLE_MIN.
  const measureMax = useCallback(() => {
    const el = ref.current;
    const middle = el?.previousElementSibling as HTMLElement | null;
    const f = frame(el);
    if (!el || !middle || !f) return 900;
    const right = f.getBoundingClientRect().right;
    const m = Math.max(MIN, Math.floor(right - middle.getBoundingClientRect().left - MIDDLE_MIN));
    setMax(m);
    return m;
  }, []);

  const apply = useCallback(
    (w: number | null, save = true) => {
      const f = frame(ref.current);
      if (!f) return;
      if (w === null) {
        f.style.removeProperty("--aside-w");
        setWidth(null);
        if (save) try { localStorage.removeItem(KEY); } catch {}
        return;
      }
      const clamped = Math.round(Math.min(Math.max(w, MIN), measureMax()));
      f.style.setProperty("--aside-w", `${clamped}px`);
      setWidth(clamped);
      if (save) try { localStorage.setItem(KEY, String(clamped)); } catch {}
    },
    [measureMax],
  );

  // The saved width, adjusted (not saved) if the window is now narrower.
  useEffect(() => {
    let saved: number | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      saved = raw ? Number(raw) : null;
    } catch {}
    if (saved && Number.isFinite(saved)) apply(saved, false);
    else measureMax();
    const onResize = () => {
      const m = measureMax();
      const f = frame(ref.current);
      const cur = f ? parseFloat(f.style.getPropertyValue("--aside-w")) : NaN;
      if (Number.isFinite(cur) && cur > m) apply(m, false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [apply, measureMax]);

  const asideWidth = () => (ref.current?.nextElementSibling as HTMLElement | null)?.getBoundingClientRect().width ?? MIN;

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = ref.current!;
    el.setPointerCapture(e.pointerId);
    const right = frame(el)?.getBoundingClientRect().right ?? window.innerWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (ev: PointerEvent) => apply(right - ev.clientX);
    const up = () => {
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
    // Left makes the right column wider: the handle moves left.
    if (e.key === "ArrowLeft") apply(asideWidth() + step);
    else if (e.key === "ArrowRight") apply(asideWidth() - step);
    else if (e.key === "Home") apply(MIN);
    else if (e.key === "End") apply(measureMax());
    else if (e.key === "Enter") apply(null);
    else return;
    e.preventDefault();
  }

  const now = width ?? Math.round(asideWidth());
  return (
    <div
      ref={ref}
      data-aside-resizer
      role="separator"
      aria-orientation="vertical"
      aria-label={t("resize")}
      aria-valuemin={MIN}
      aria-valuemax={max}
      aria-valuenow={now}
      aria-valuetext={t("resizeValue", { width: now })}
      title={t("resizeHint")}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => apply(null)}
      className="group relative z-10 -mr-1 hidden w-2 shrink-0 cursor-col-resize touch-none self-stretch outline-none xl:block"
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
  );
}
