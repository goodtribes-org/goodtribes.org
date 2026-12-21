"use client";

import { useTranslations } from "next-intl";
import { CANVAS_BLOCK_BORDER } from "@/lib/canvasBlockStatus";

// Key for the coloured block borders (lib/canvasBlockStatus.ts). The colour
// is never the only signal: empty blocks say so in text, and filled ones
// carry the status badge (Utkast, Antagande, Testat).
export default function CanvasStatusLegend() {
  const t = useTranslations("CanvasStatusLegend");
  const item = (cls: string, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded-sm border-2 bg-white ${cls}`} aria-hidden />
      {label}
    </span>
  );
  return (
    <p className="mt-2 flex flex-wrap justify-end gap-x-4 gap-y-1 text-[13px] text-secondary-ink">
      {item(CANVAS_BLOCK_BORDER.tested, t("tested"))}
      {item(CANVAS_BLOCK_BORDER.assumption, t("assumption"))}
      {item(CANVAS_BLOCK_BORDER.draft, t("draft"))}
      {item(CANVAS_BLOCK_BORDER.empty, t("empty"))}
    </p>
  );
}
