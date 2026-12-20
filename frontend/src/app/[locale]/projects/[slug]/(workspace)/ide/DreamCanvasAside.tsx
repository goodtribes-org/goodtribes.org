"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { LEAN_CANVAS_BLOCKS, type LeanCanvasField } from "../lean-canvas/fields";

// Which canvas blocks each Dröm step builds on, marked "Här" in the right
// column (#840). The canvas step itself has the canvas in the middle, so the
// right column stays empty there.
const STEP_BLOCKS: Record<string, LeanCanvasField[]> = {
  dream_defined: ["purpose", "impact"],
  ai_reviewed: ["impact"],
  target_audience_interviews: ["customerSegments", "jobsToBeDone"],
  market_scan_partners: ["unfairAdvantage", "uniqueValueProposition"],
};

// The Social Lean Canvas's own layout: purpose and impact on top, five
// columns in the middle, costs and revenue below (10-column grid).
// On a phone (the sheet) two blocks a row; from sm the canvas's own shape.
const PLACE: Record<string, string> = {
  purpose: "col-span-5",
  impact: "col-span-5",
  jobs: "col-span-5 sm:col-span-2 sm:row-span-2",
  solution: "col-span-5 sm:col-span-2",
  uvp: "col-span-5 sm:col-span-2 sm:row-span-2",
  advantage: "col-span-5 sm:col-span-2",
  segments: "col-span-5 sm:col-span-2 sm:row-span-2",
  metrics: "col-span-5 sm:col-span-2",
  channels: "col-span-5 sm:col-span-2",
  cost: "col-span-5",
  revenue: "col-span-5",
};
// Grid order: row by row, so the spans fall into place.
const ORDER = ["purpose", "impact", "jobs", "solution", "uvp", "advantage", "segments", "metrics", "channels", "cost", "revenue"];

const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/**
 * The whole Social Lean Canvas beside the Dröm phase's steps, the block the
 * step works on marked. Read-only: a block leads to the canvas step, where
 * it's edited.
 */
export default function DreamCanvasAside({
  slug,
  canvas,
  defaultStep,
}: {
  slug: string;
  canvas: Partial<Record<LeanCanvasField, string | null>> | null;
  // The step the page opens on without ?step= (its first open step).
  defaultStep: string | null;
}) {
  const t = useTranslations("DreamCanvasAside");
  const tField = useTranslations("LeanCanvasHistory");
  const tPage = useTranslations("LeanCanvasPage");
  const step = useSearchParams().get("step") ?? defaultStep;
  if (step === "lean_canvas_created") return null;
  const here = new Set(STEP_BLOCKS[step ?? ""] ?? []);
  const blocks = ORDER.map((area) => LEAN_CANVAS_BLOCKS.find((b) => b.area === area)!);

  return (
    <WorkspaceAside title={t("title")}>
      <div className="grid grid-cols-10 gap-1.5">
        {blocks.map((b) => {
          const text = plain(canvas?.[b.field] ?? "");
          const isHere = here.has(b.field);
          const label = tField(`field${b.translationKey}`);
          return (
            <Link
              key={b.field}
              href={`/projects/${slug}/ide?step=lean_canvas_created#lean-canvas`}
              aria-label={`${label}${isHere ? `, ${t("here")}` : ""}: ${text || t("empty")}`}
              className={`${PLACE[b.area]} flex min-h-[5.5rem] min-w-0 flex-col gap-1 rounded-lg border p-2 text-left [hyphens:auto] [overflow-wrap:anywhere] transition-colors ${
                isHere ? "border-seagrass bg-seagrass/10 ring-1 ring-seagrass" : "border-dark-slate/15 bg-white hover:border-seagrass/60"
              }`}
            >
              <span className="flex flex-wrap items-center gap-1">
                <span className="min-w-0 text-[11px] font-bold leading-tight text-dark-slate">{label}</span>
                {isHere && <span className="shrink-0 rounded-full bg-seagrass px-1.5 text-[10px] font-semibold text-white">{t("here")}</span>}
              </span>
              <span className={`line-clamp-4 text-[11px] leading-snug ${text ? "text-dark-slate/75" : "italic text-dark-slate/40"}`}>{text || t("empty")}</span>
            </Link>
          );
        })}
      </div>
      <p className="text-[11px] text-dark-slate/50">{t("hint")}</p>
      <p className="text-[10px] text-dark-slate/40">{tPage("attribution")}</p>
    </WorkspaceAside>
  );
}
