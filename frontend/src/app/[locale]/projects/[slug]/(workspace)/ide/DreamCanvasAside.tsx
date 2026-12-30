"use client";

import { usePhaseStep } from "@/lib/phaseStepStore";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import PhaseLeft from "@/components/resan/PhaseLeft";
import StepCards, { type StepCard } from "./StepCards";
import { LEAN_CANVAS_BLOCKS, type LeanCanvasField } from "../lean-canvas/fields";

// Which canvas blocks each Dröm step builds on, marked "Här" in the right
// column (#840, Codex's page table, 20 Dec).
const STEP_BLOCKS: Record<string, LeanCanvasField[]> = {
  dream_defined: ["purpose", "impact"],
  ai_reviewed: ["impact"],
  target_audience_interviews: ["customerSegments", "jobsToBeDone"],
  market_scan_partners: ["unfairAdvantage", "uniqueValueProposition"],
};
const CANVAS_STEP = "lean_canvas_created";
// Steps that have tasks of their own (not "Börja här" or the gate).
const NO_TASKS = new Set(["start", "gate"]);

// The Social Lean Canvas's own layout: purpose and impact on top, five
// columns in the middle, costs and revenue below (10-column grid). On a
// phone (the sheet) two blocks a row; from sm the canvas's own shape.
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

// Where a long Swedish word may break in a narrow block. Browsers without
// Swedish hyphenation otherwise cut it anywhere ("Kundsegme-nt").
const soft = (label: string) => label.replace(/(värde)(erbjudande)|(kund)(segment)/gi, (_, a, b, c, d) => (a ? `${a}\u00AD${b}` : `${c}\u00AD${d}`));

const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** A block's text: four lines in the sheet; in the column as many whole lines
 *  as the block's height holds. The text never decides the height itself. */
function BlockText({ text, empty }: { text: string; empty: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState(4);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(() => {
      if (!box.current || !inner.current) return;
      const style = getComputedStyle(inner.current);
      setLines(style.position === "absolute" ? Math.max(1, Math.floor(box.current.clientHeight / parseFloat(style.lineHeight))) : 4);
    });
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={box} className="block min-h-0 xl:relative xl:flex-1">
      <span
        ref={inner}
        style={{ WebkitLineClamp: lines }}
        className={`line-clamp-4 text-[11px] leading-snug xl:absolute xl:inset-x-0 xl:top-0 xl:text-xs xl:leading-snug xl:@min-[760px]:text-sm xl:@min-[760px]:leading-snug ${text ? "text-dark-slate/75" : "italic text-dark-slate/40"}`}
      >
        {text || empty}
      </span>
    </span>
  );
}

/**
 * The right column beside the Dröm phase's steps: the whole Social Lean
 * Canvas with the blocks the step works on marked, the step's tasks, and
 * (until the project's Hem takes them) sharing and help. On the canvas step
 * a block chooses what the middle shows (?ruta=); from another step it
 * opens that block on the canvas step, with the way back (?fran=). Reading
 * or choosing never changes anything.
 */
export default function DreamCanvasAside({
  slug,
  canvas,
  defaultStep,
  cardsByStep,
  canEdit,
  me,
  tools,
}: {
  slug: string;
  canvas: Partial<Record<LeanCanvasField, string | null>> | null;
  // The step the page opens on without ?step= (its first open step).
  defaultStep: string | null;
  cardsByStep: Record<string, StepCard[]>;
  canEdit: boolean;
  me: string | null;
  // Sharing and help that used to sit above the step in the middle.
  tools?: ReactNode;
}) {
  const t = useTranslations("DreamCanvasAside");
  const tField = useTranslations("LeanCanvasHistory");
  const tPage = useTranslations("LeanCanvasPage");
  const params = useSearchParams();
  // The step in the middle (PhaseSteps), so both columns agree.
  const step = usePhaseStep(params.get("step") ?? defaultStep);
  const onePlace = useOnePlace();
  const onCanvas = step === CANVAS_STEP;
  const chosen = onCanvas ? (LEAN_CANVAS_BLOCKS.find((b) => b.field === params.get("ruta"))?.field ?? "purpose") : null;
  const here = new Set<string>(onCanvas ? [chosen!] : (STEP_BLOCKS[step ?? ""] ?? []));
  const blocks = ORDER.map((area) => LEAN_CANVAS_BLOCKS.find((b) => b.area === area)!);
  // The step the person came from stays while they move between blocks.
  const from = onCanvas ? params.get("fran") : step;
  const href = (field: string) =>
    `/projects/${slug}/ide?step=${CANVAS_STEP}&ruta=${field}${from ? `&fran=${from}` : ""}#lean-canvas`;

  return (
    <WorkspaceAside title={t("title")}>
      {/* In the column the canvas takes the height the rest leaves (#929): the
          narrow blocks in the middle get twice the height of the wide ones. */}
      <div className="@container flex flex-col xl:min-h-[30rem] xl:shrink-0 xl:grow">
      <div className="grid grid-cols-10 gap-1.5 xl:shrink-0 xl:grow xl:grid-rows-[minmax(5.5rem,1fr)_minmax(6rem,2fr)_minmax(6rem,2fr)_minmax(5.5rem,1fr)]">
        {blocks.map((b) => {
          const text = plain(canvas?.[b.field] ?? "");
          const isHere = here.has(b.field);
          const label = tField(`field${b.translationKey}`);
          return (
            <Link
              key={b.field}
              href={href(b.field)}
              scroll={false}
              aria-current={onCanvas && isHere ? "true" : undefined}
              aria-label={`${label}${isHere ? `, ${t("here")}` : ""}: ${text || t("empty")}`}
              className={`${PLACE[b.area]} flex min-h-[5.5rem] min-w-0 flex-col gap-1 rounded-lg border p-2 text-left transition-colors [hyphens:auto] [overflow-wrap:anywhere] ${
                isHere ? "border-seagrass bg-seagrass/10 ring-1 ring-seagrass" : "border-dark-slate/15 bg-white hover:border-seagrass/60"
              }`}
            >
              <span className="flex flex-wrap items-center gap-1">
                <span className="min-w-0 text-[11px] font-bold leading-tight text-dark-slate xl:text-xs xl:@min-[760px]:text-sm">{soft(label)}</span>
                {isHere && <span className="shrink-0 rounded-full bg-seagrass px-1.5 text-[10px] font-semibold text-white">{t("here")}</span>}
              </span>
              <BlockText text={text} empty={t("empty")} />
            </Link>
          );
        })}
      </div>
      </div>
      <p className="text-[11px] text-dark-slate/50">{onCanvas ? t("hintCanvas") : t("hint")}</p>
      <p className="text-[10px] text-dark-slate/40">{tPage("attribution")}</p>
      {onePlace && step === "gate" && <PhaseLeft slug={slug} team={canEdit} cards={Object.values(cardsByStep).flat()} />}
      {step && !NO_TASKS.has(step) && (
        <StepCards key={step} slug={slug} stepKey={step} cards={cardsByStep?.[step] ?? []} canEdit={canEdit} me={me} inline />
      )}
      {tools && (
        <section aria-labelledby="aside-tools-heading" className="mt-2 flex flex-col gap-3 border-t border-[#E2E2E0] pt-4">
          <h3 id="aside-tools-heading" className="m-0 text-sm font-semibold text-dark-slate">{t("toolsHeading")}</h3>
          {tools}
        </section>
      )}
    </WorkspaceAside>
  );
}
