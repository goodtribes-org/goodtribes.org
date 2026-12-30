"use client";

import { usePhaseStep } from "@/lib/phaseStepStore";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import CoachAsk from "@/components/workspace/CoachAsk";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import PhaseLeft from "@/components/resan/PhaseLeft";
import StepCards, { type StepCard } from "../ide/StepCards";

const READER = "/img/arbetsyta/vandrare-gron.webp";

/**
 * The right column beside a phase's steps after Dröm (#840): the step's
 * way back to the idea the phase builds on, its tasks (?step=, or the page's
 * first open step), whatever the page adds (tools) and the coach (#929). Only in the
 * three-column workspace; without it the tasks stay under each step.
 */
export default function PhaseStepAside({
  slug,
  defaultStep,
  cardsByStep,
  noTasks = [],
  canEdit,
  me,
  tools,
}: {
  slug: string;
  defaultStep: string | null;
  cardsByStep: Record<string, StepCard[]>;
  /** Steps without tasks of their own (the gate). */
  noTasks?: string[];
  canEdit: boolean;
  me: string | null;
  tools?: ReactNode;
}) {
  // The column is filled after hydration, so its picture would come last.
  const onePlace = useOnePlace();
  if (!onePlace) preload(READER, { as: "image" });
  const t = useTranslations("PhaseStepAside");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const params = useSearchParams();
  // The step in the middle (PhaseSteps), so both columns agree.
  const step = usePhaseStep(params.get("step") ?? defaultStep);

  const hasTasks = !!step && !noTasks.includes(step);
  if (onePlace) {
    return (
      <WorkspaceAside title={t("title")} openLabel={t("open")}>
        {hasTasks ? <StepCards key={step} slug={slug} stepKey={step} cards={cardsByStep[step] ?? []} canEdit={canEdit} me={me} inline /> : <PhaseLeft slug={slug} team={canEdit} cards={Object.values(cardsByStep).flat()} />}
        <p className="m-0 mt-2 border-t border-dark-slate/15 pt-4 text-[16px] text-dark-slate">
          {t("dream")}: <Link href={`/projects/${slug}/ide?step=lean_canvas_created#lean-canvas`} className="font-semibold text-[var(--c)] underline underline-offset-4">{t("canvasHint")}</Link>
        </p>
        {tools && <div className="flex flex-col gap-3 border-t border-dark-slate/15 pt-4">{tools}</div>}
      </WorkspaceAside>
    );
  }
  return (
    <WorkspaceAside title={t("title")} openLabel={t("open")} stepSupport>
      {/* The step is the heading in the middle; the sheet covers it. */}
      {hasTasks && tStep.has(step) && <p className="m-0 -mt-3 text-base font-semibold text-dark-slate xl:hidden">{tStep(step)}</p>}
      <div className="@container">
        <div className="flex items-stretch overflow-hidden rounded-[20px] bg-[#DDF3D0]">
          <img src={READER} width={466} height={536} alt="" className="-mb-1 mt-2 hidden h-[112px] w-auto shrink-0 self-end @min-[230px]:block @min-[320px]:ml-2 @min-[320px]:h-[150px]" />
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-3 py-3">
            <p className="m-0 text-[17px] font-bold leading-tight text-dark-slate">{t("dream")}</p>
            <Link href={`/projects/${slug}/ide?step=lean_canvas_created#lean-canvas`} className="text-[15px] font-semibold text-action underline underline-offset-4">
              {t("canvas")}
            </Link>
            <span className="text-sm text-dark-slate/70">{t("canvasHint")}</span>
          </div>
        </div>
      </div>
      <div className="border-t border-[#C9D9E5] pt-5">
        {hasTasks ? (
          <StepCards key={step} slug={slug} stepKey={step} cards={cardsByStep[step] ?? []} canEdit={canEdit} me={me} inline />
        ) : (
          <p className="m-0 text-[15px] text-dark-slate/75">{t("noTasks")}</p>
        )}
      </div>
      {tools && <div className="flex flex-col gap-3 border-t border-[#C9D9E5] pt-5">{tools}</div>}
      <CoachAsk />
    </WorkspaceAside>
  );
}
