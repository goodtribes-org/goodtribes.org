"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FRAME, readWidth, saveWidth, type FrameColumn } from "./columns";

// An edge of the project's frame (#1073) to drag, or to move with the arrow
// keys: the menu's, and the one between the middle and the right column.
// Double click or Enter gives the fixed width back. The site enlarges the
// frame on wide screens, so the pointer's way is counted back into its pixels.
const LARGE = "(min-width: 1760px)";

export default function FrameEdge({ of }: { of: "menu" | "middle" }) {
  const t = useTranslations("OnePlace");
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number } | null>(null);
  const [column, setColumn] = useState<FrameColumn>(of);
  const [now, setNow] = useState<number>(FRAME[of].start);
  const cfg = FRAME[column];
  // The right column grows when its edge goes left.
  const way = column === "side" ? -1 : 1;

  const frame = () => ref.current?.closest<HTMLElement>("[data-one]") ?? null;
  const set = (value: number | null, save = true) => {
    const f = frame();
    if (!f) return;
    // Never past what the window has: the others keep their least.
    const others = column === "menu" ? 0 : (f.querySelector<HTMLElement>("[data-one-menu]")?.offsetWidth ?? 0);
    const room = f.offsetWidth - others - 64 - (column === "side" ? 520 : 340);
    const next = value === null ? null : Math.round(Math.max(cfg.min, Math.min(cfg.max, column === "menu" ? cfg.max : room, value)));
    if (next === null) f.style.removeProperty(cfg.cssVar);
    else f.style.setProperty(cfg.cssVar, `${next}px`);
    setNow(next ?? cfg.start);
    if (save) saveWidth(cfg.key, next);
  };

  useEffect(() => {
    if (of === "menu") return;
    const mq = window.matchMedia(LARGE);
    const update = () => setColumn(mq.matches ? "middle" : "side");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [of]);
  useEffect(() => {
    const saved = readWidth(cfg.key);
    if (saved) set(saved, false);
    else setNow(cfg.start);
    // The saved width is read once for each column this edge moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [column]);

  const stop = () => {
    drag.current = null;
    frame()?.removeAttribute("data-dragging");
  };
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="vertical"
      tabIndex={0}
      aria-label={t(of === "menu" ? "edgeMenu" : "edgeMiddle")}
      title={t("edgeHint")}
      aria-valuemin={cfg.min}
      aria-valuemax={cfg.max}
      aria-valuenow={now}
      data-aside-resizer={of === "middle" ? "" : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus({ preventScroll: true });
        drag.current = { x: e.clientX, from: now };
        frame()?.setAttribute("data-dragging", "");
      }}
      onPointerMove={(e) => {
        const f = frame();
        if (!drag.current || !f) return;
        const zoom = f.getBoundingClientRect().width / f.offsetWidth || 1;
        set(drag.current.from + (way * (e.clientX - drag.current.x)) / zoom);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={() => set(null)}
      onKeyDown={(e) => {
        const by = e.key === "ArrowRight" ? 20 : e.key === "ArrowLeft" ? -20 : 0;
        if (by) set(now + way * by);
        else if (e.key === "Home") set(cfg.min);
        else if (e.key === "End") set(cfg.max);
        else if (e.key === "Enter") set(null);
        else return;
        e.preventDefault();
      }}
      className={`group relative z-20 -mx-4 hidden w-4 shrink-0 cursor-col-resize touch-none self-stretch outline-none ${of === "menu" ? "lg:block" : "xl:block"}`}
    >
      <span aria-hidden className="sticky top-[45vh] mx-auto block h-14 w-1.5 rounded-full bg-white/80 shadow-sm transition-colors group-hover:bg-[var(--c)] group-focus-visible:bg-[var(--c)] group-active:bg-[var(--c)]" />
    </div>
  );
}
