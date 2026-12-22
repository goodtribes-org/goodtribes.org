"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useThreeColumns } from "./WorkspaceMode";
import { COLUMN_KEYS, readWidth, saveWidth } from "./columns";

export const WORK_WIDTH = 720;
const MIN = 420;
const MAX = 2400;
const STEP = 16;

/**
 * The grips on both edges of a step's card in the three-column workspace
 * (#929): how wide the work in the middle is. The card is centred, so it
 * grows on both sides at once. The width is a CSS variable on the frame
 * (--work-w, read in WorkspaceFrame), kept in this browser. Same keys as
 * the column handles (AsideResizer).
 */
export default function WorkGrips() {
  const threeColumns = useThreeColumns();
  const t = useTranslations("WorkspaceAside");
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(WORK_WIDTH);

  const frame = () => ref.current?.closest<HTMLElement>("[data-three-col]") ?? null;
  useEffect(() => {
    const saved = readWidth(COLUMN_KEYS.work);
    if (!threeColumns || !saved) return;
    setValue(saved);
    frame()?.style.setProperty("--work-w", `${saved}px`);
  }, [threeColumns]);
  if (!threeColumns) return null;

  const width = () => ref.current?.parentElement?.getBoundingClientRect().width ?? value;
  const room = () => Math.min(MAX, ref.current?.closest("[data-phase-page]")?.clientWidth ?? MAX);
  function apply(w: number | null) {
    const next = w === null ? null : Math.round(Math.max(MIN, Math.min(w, room())));
    if (next === null) frame()?.style.removeProperty("--work-w");
    else frame()?.style.setProperty("--work-w", `${next}px`);
    setValue(next ?? WORK_WIDTH);
    saveWidth(COLUMN_KEYS.work, next);
  }

  const grip = (edge: "left" | "right") => {
    const dir = edge === "right" ? 1 : -1;
    return (
      <div
        ref={edge === "left" ? ref : undefined}
        role="separator"
        aria-orientation="vertical"
        aria-label={t(edge === "left" ? "resizeWorkLeft" : "resizeWorkRight")}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={value}
        aria-valuetext={t("resizeValue", { width: value })}
        title={t("resizeHint")}
        tabIndex={0}
        onDoubleClick={() => apply(null)}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          const el = e.currentTarget;
          el.focus({ preventScroll: true });
          el.setPointerCapture(e.pointerId);
          const x = e.clientX;
          const w = width();
          const move = (ev: PointerEvent) => ev.clientX !== x && apply(w + (ev.clientX - x) * dir * 2);
          const stop = () => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", stop);
            el.removeEventListener("pointercancel", stop);
          };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", stop);
          el.addEventListener("pointercancel", stop);
        }}
        onKeyDown={(e) => {
          const step = (e.shiftKey ? 4 : 1) * STEP;
          if (e.key === "ArrowRight") apply(width() + dir * step);
          else if (e.key === "ArrowLeft") apply(width() - dir * step);
          else if (e.key === "Home") apply(MIN);
          else if (e.key === "End") apply(room());
          else if (e.key === "Enter") apply(null);
          else return;
          e.preventDefault();
        }}
        className={`group absolute inset-y-0 z-10 hidden w-5 cursor-col-resize touch-none select-none items-center justify-center outline-none lg:flex ${edge === "left" ? "-left-2.5" : "-right-2.5"}`}
      >
        <span aria-hidden className="absolute inset-y-4 w-[3px] rounded-full bg-transparent group-hover:bg-action group-focus-visible:bg-action group-active:bg-action" />
        <span aria-hidden className="relative h-10 w-1.5 rounded-full bg-[#8FA3B0] ring-2 ring-white group-hover:bg-action group-focus-visible:bg-action group-active:bg-action" />
      </div>
    );
  };
  return (
    <>
      {grip("left")}
      {grip("right")}
    </>
  );
}
