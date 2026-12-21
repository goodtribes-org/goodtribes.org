"use client";

import { usePhaseStep } from "@/lib/phaseStepStore";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import StepCards, { type StepCard } from "../ide/StepCards";

/**
 * The right column beside a phase's steps after Dröm (#840): the step's
 * tasks (?step=, or the page's first open step), whatever the page adds
 * (tools), and a way back to the idea the phase builds on. Only in the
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
  const t = useTranslations("PhaseStepAside");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const params = useSearchParams();
  // The step in the middle (PhaseSteps), so both columns agree.
  const step = usePhaseStep(params.get("step") ?? defaultStep);

  return (
    <WorkspaceAside title={t("title")} openLabel={t("open")}>
      {step && !noTasks.includes(step) && tStep.has(step) && (
        <p className="m-0 text-sm font-semibold text-dark-slate">{tStep(step)}</p>
      )}
      {step && !noTasks.includes(step) ? (
        <StepCards key={step} slug={slug} stepKey={step} cards={cardsByStep[step] ?? []} canEdit={canEdit} me={me} inline />
      ) : (
        <p className="text-sm text-dark-slate/60">{t("noTasks")}</p>
      )}
      {tools && <div className="flex flex-col gap-3 border-t border-[#E2E2E0] pt-4">{tools}</div>}
      <p className="border-t border-[#E2E2E0] pt-4 text-sm">
        <Link href={`/projects/${slug}/ide?step=lean_canvas_created#lean-canvas`} className="font-semibold text-seagrass hover:underline">
          {t("canvas")}
        </Link>
        <span className="block text-xs text-dark-slate/55">{t("canvasHint")}</span>
      </p>
    </WorkspaceAside>
  );
}
