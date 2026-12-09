import { cache } from "react";
import { uppstartStepsDone } from "@/lib/mvp";
import { lanseringStepsDone } from "@/lib/pilot";
import { etableraStepsDone } from "@/lib/establish";
import { skalaStepsDone } from "@/lib/scaling";
import { impactStepsDone } from "@/lib/impactStory";
import { decidedSince, lastRestartAt } from "@/lib/phaseRestart";
import { prisma } from "@/lib/prisma";
import { interviewCount as countInterviews } from "@/lib/interviews";
import { autoDoneKeys, type ProjectSignals } from "@/lib/phaseProgress";
import { LEAN_CANVAS_BLOCKS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/fields";

const filled = (row: Record<string, unknown> | null | undefined, fields: readonly string[]) =>
  fields.filter((f) => typeof row?.[f] === "string" && (row[f] as string).trim()).length;

// The project data behind the phase bars' automatic ticks (see
// lib/phaseProgress.ts). A handful of counts in one round of parallel
// queries, deduplicated per request by React's cache() — the project page
// renders both the phase bar and the checklist widget from it.
export const getProjectSignals = cache(async (projectId: string, slug: string): Promise<ProjectSignals> => {
  const [
    project, interviewCount, marketScanCount, uppstartPlan, mvpTestCount, evaluation, pilotGate, launch, pages, campaign, applications,
    activePartnerships, establishment, scalingPlan, instances, reports, followup, inReview, partnerConfirmations,
  ] = await Promise.all([
    prisma.project.findUnique({
      where: { id: projectId },
      select: {
        summary: true,
        description: true,
        sdgGoals: true,
        leanCanvas: true,
        valueProposition: true,
        impactModel: true,
        dreamConversation: { select: { status: true } },
        openForReplication: true,
      },
    }),
    countInterviews(projectId, slug),
    prisma.marketScanEntry.count({ where: { projectSlug: slug } }),
    prisma.projectPlan.findUnique({ where: { projectSlug: slug }, select: { hypothesis: true, mvpType: true, mvpDescription: true, pilotWhere: true, pilotWho: true, pilotDuration: true } }),
    prisma.mvpTest.count({ where: { projectId } }),
    prisma.pilotEvaluation.findUnique({ where: { projectSlug: slug }, select: { successCriteria: true, executionNotes: true, startedAt: true, criteriaResults: true } }),
    // Since the latest restart (#313): a moved-back project decides again.
    lastRestartAt(projectId).then((restartAt) => prisma.phaseGateDecision.findFirst({ where: { projectId, fromPhase: "PRODUCTION", ...decidedSince(restartAt) }, select: { id: true } })),
    prisma.launchPlan.findUnique({ where: { projectSlug: slug }, select: { targetAudience: true, howToReach: true } }),
    prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: slug, slug: "playbook" } }, select: { content: true } }),
    prisma.fundingCampaign.findUnique({ where: { projectId }, select: { id: true, _count: { select: { pledges: { where: { pledgeStatus: "confirmed" } } } } } }),
    prisma.fundingApplication.findMany({ where: { projectId, status: { in: ["submitted", "awarded"] } }, select: { status: true } }),
    prisma.partnership.count({ where: { projectId, status: "active" } }),
    prisma.establishmentPlan.findUnique({ where: { projectSlug: slug }, select: { supporterBaseNotes: true } }),
    prisma.scalingPlan.findUnique({ where: { projectSlug: slug }, select: { goals: true, geographies: true, growthPath: true, coreFixed: true, teamOrLicenseModel: true, capitalPlan: true } }),
    prisma.projectInstance.findMany({ where: { parentSlug: slug }, select: { status: true } }),
    prisma.impactReport.findMany({ where: { projectId, kind: "DELIVERED", rejectedAt: null }, select: { verifiedAt: true } }),
    prisma.impactFollowup.findUnique({
      where: { projectSlug: slug },
      select: { story: true, voiceQuote: true, voiceConsent: true, externalVerificationNotes: true, celebrationNotes: true, storySharedAt: true, nextStepDecision: true },
    }),
    prisma.kanbanCard.findMany({
      where: { projectSlug: slug, phase: { in: ["IDEA", "SPRINT"] }, stepKey: { not: null }, column: "REVIEW" },
      select: { stepKey: true },
      distinct: ["stepKey"],
    }),
    prisma.impactConfirmation.count({ where: { projectId, confirmedAt: { not: null } } }),
  ]);
  const awarded = applications.some((a) => a.status === "awarded");
  return {
    ideaStepsInReview: inReview.map((c) => c.stepKey!),
    dreamConfirmed: project?.dreamConversation?.status === "confirmed",
    hasSummaryAndDescription: !!project?.summary?.trim() && !!project?.description?.trim(),
    sdgCount: project?.sdgGoals.length ?? 0,
    leanCanvasFilled: filled(project?.leanCanvas as Record<string, unknown> | null, LEAN_CANVAS_BLOCKS.map((b) => b.field)),
    valuePropositionFilled: filled(project?.valueProposition as Record<string, unknown> | null, VALUE_PROPOSITION_FIELDS),
    impactModelFilled: filled(project?.impactModel as Record<string, unknown> | null, IMPACT_MODEL_FIELDS),
    impactModelFields: IMPACT_MODEL_FIELDS.length,
    interviewCount,
    marketScanCount,
    uppstartDone: uppstartStepsDone(uppstartPlan, mvpTestCount, evaluation?.successCriteria),
    lanseringDone: lanseringStepsDone({ evaluation, launch }),
    pilotGateDecided: !!pilotGate,
    etableraDone: etableraStepsDone({
      playbookHtml: pages?.content,
      fundingSecured: awarded || (campaign?._count.pledges ?? 0) > 0,
      activePartnerships,
      supporterBaseNotes: establishment?.supporterBaseNotes,
    }),
    skalaDone: skalaStepsDone({
      plan: scalingPlan,
      replicationOpened: !!project?.openForReplication || instances.length > 0,
      approvedInstance: instances.some((i) => i.status === "approved"),
    }),
    impactDone: impactStepsDone({ followup, deliveredReports: reports.length, verifiedDeliveredReports: reports.filter((r) => r.verifiedAt).length, partnerConfirmations }),
  };
});

export async function getAutoDoneKeys(projectId: string, slug: string): Promise<string[]> {
  return autoDoneKeys(await getProjectSignals(projectId, slug));
}
