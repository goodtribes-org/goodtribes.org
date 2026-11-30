import Link from "next/link";
import type { ProjectPhase } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { overviewPathFor } from "@/lib/projectPhase";
import { getProjectJourney } from "@/lib/projectJourney";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import MemberNextSteps, { type NextStepItem } from "../MemberNextSteps";
import FirstTaskPrompt from "../FirstTaskPrompt";

// What waits for a member, at the top of the workspace (moved from the
// project page, which is the visitor's page since #383): the next steps
// (#275), the lead's prompt for a first task (#284) and the way back into
// the current phase. Visitors see none of it.
export default async function WorkspaceHeadsUp({
  project,
  userId,
  userName,
  isLead,
}: {
  project: { id: string; slug: string; phase: ProjectPhase; abandonedAt: Date | null; publishedAt: Date | null; joinRequestCount: number };
  userId: string;
  userName: string | null;
  isLead: boolean;
}) {
  if (project.abandonedAt) return null;
  const slug = project.slug;
  const [t, tPhase, tChecklist] = await Promise.all([
    getTranslations("ProjectDetailPage"),
    getTranslations("ProjectPhase"),
    getTranslations("ProjectPhaseChecklist"),
  ]);
  const [pendingOffers, inReview, mine, openFirstTasks, aiAvailable, journey] = await Promise.all([
    isLead
      ? prisma.taskOffer.findMany({ where: { status: "PENDING", card: { projectSlug: slug } }, select: { cardId: true }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
    isLead ? prisma.kanbanCard.count({ where: { projectSlug: slug, column: "REVIEW" } }) : Promise.resolve(0),
    prisma.kanbanCard.count({ where: { projectSlug: slug, assigneeId: userId, column: { not: "DONE" } } }),
    isLead ? prisma.kanbanCard.count({ where: { projectSlug: slug, openToPublic: true, column: { not: "DONE" } } }) : Promise.resolve(1),
    isLead ? isAiProjectStartAvailable(userId) : Promise.resolve(false),
    getProjectJourney({ id: project.id, slug, phase: project.phase }),
  ]);

  const items: NextStepItem[] = [];
  if (pendingOffers.length > 0) {
    items.push({ key: "offers", label: t("nextStepOffers", { count: pendingOffers.length }), href: `/projects/${slug}/tasks?card=${pendingOffers[0].cardId}`, cta: t("nextStepOffersCta") });
  }
  if (inReview > 0) {
    items.push({ key: "review", label: t("nextStepReview", { count: inReview }), href: `/projects/${slug}/tasks`, cta: t("nextStepReviewCta") });
  }
  if (journey.nextStepKey && journey.nextStepHref) {
    items.push({ key: "step", label: t("nextStepPhase", { step: tChecklist(journey.nextStepKey) }), href: journey.nextStepHref, cta: t("nextStepPhaseCta") });
  }
  if (isLead && project.joinRequestCount > 0) {
    items.push({ key: "join", label: t("nextStepJoin", { count: project.joinRequestCount }), href: `/projects/${slug}/members`, cta: t("nextStepJoinCta") });
  }
  if (mine > 0) {
    items.push({ key: "mine", label: t("nextStepMine", { count: mine }), href: `/projects/${slug}/tasks`, cta: t("nextStepMineCta") });
  }

  const first = userName?.split(" ")[0];
  return (
    <div className="space-y-4">
      <MemberNextSteps heading={first ? t("nextStepsHeading", { name: first }) : t("nextStepsHeadingNoName")} items={items} />
      {isLead && openFirstTasks === 0 && (
        <FirstTaskPrompt projectId={project.id} slug={slug} published={!!project.publishedAt} aiAvailable={aiAvailable} />
      )}
      {isLead && (
        <Link
          href={`/projects/${slug}/${overviewPathFor(project.phase)}`}
          className="flex items-center justify-between gap-3 rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-3 text-sm font-semibold text-seagrass hover:bg-seagrass/10"
        >
          {t("continuePhase", { phase: tPhase(project.phase) })} <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}
