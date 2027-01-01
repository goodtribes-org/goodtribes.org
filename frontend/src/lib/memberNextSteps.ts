import type { ProjectPhase } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { getProjectJourney } from "@/lib/projectJourney";
import type { StartNow } from "@/lib/startNowRules";
import { approverIn, ownWorkWhere } from "@/lib/ownApproval";

// The 1–3 things waiting for a member (#275), most urgent first: offers and
// reviews a lead must answer, the phase's next step, join requests, your own
// cards. Shown at the top of Arbetsyta and, first item only, on the project
// card (#272).
export type NextStepItem = { key: string; label: string; href: string; cta: string };

export async function getMemberNextSteps({
  project,
  userId,
  isLead,
  startNow = null,
}: {
  project: { id: string; slug: string; phase: ProjectPhase; joinRequestCount: number };
  userId: string;
  isLead: boolean;
  /** Private start (#1000): asked before the phase's own step. */
  startNow?: StartNow | null;
}): Promise<NextStepItem[]> {
  const slug = project.slug;
  const [t, tChecklist] = await Promise.all([getTranslations("ProjectDetailPage"), getTranslations("ProjectPhaseChecklist")]);
  const [pendingOffers, inReview, mine, journey] = await Promise.all([
    isLead
      ? prisma.taskOffer.findMany({ where: { status: "PENDING", card: { projectSlug: slug } }, select: { cardId: true }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
    isLead ? prisma.kanbanCard.count({ where: { projectSlug: slug, column: "REVIEW", ...((await approverIn(project.id, userId)).mayOwn ? {} : { NOT: ownWorkWhere(userId) }) } }) : Promise.resolve(0),
    prisma.kanbanCard.count({ where: { projectSlug: slug, assigneeId: userId, column: { not: "DONE" } } }),
    getProjectJourney({ id: project.id, slug, phase: project.phase }),
  ]);

  const items: NextStepItem[] = [];
  if (pendingOffers.length > 0) {
    items.push({ key: "offers", label: t("nextStepOffers", { count: pendingOffers.length }), href: `/projects/${slug}/tasks?card=${pendingOffers[0].cardId}`, cta: t("nextStepOffersCta") });
  }
  if (inReview > 0) {
    items.push({ key: "review", label: t("nextStepReview", { count: inReview }), href: `/projects/${slug}/tasks`, cta: t("nextStepReviewCta") });
  }
  if (startNow) {
    const tStart = await getTranslations("ProjectStart");
    items.push(startNow.kind === "question"
      ? { key: "start", label: tStart(`ask.${startNow.question.area}`), href: `/projects/${slug}/arbetsyta`, cta: tStart("continue") }
      : { key: "start", label: tStart("inviteWhy"), href: `/projects/${slug}/members#bjud-in`, cta: tStart("inviteSomeone") });
  } else if (journey.nextStepKey && journey.nextStepHref) {
    items.push({ key: "step", label: t("nextStepPhase", { step: tChecklist(journey.nextStepKey) }), href: journey.nextStepHref, cta: t("nextStepPhaseCta") });
  }
  if (isLead && project.joinRequestCount > 0) {
    items.push({ key: "join", label: t("nextStepJoin", { count: project.joinRequestCount }), href: `/projects/${slug}/members`, cta: t("nextStepJoinCta") });
  }
  if (mine > 0) {
    items.push({ key: "mine", label: t("nextStepMine", { count: mine }), href: `/projects/${slug}/tasks`, cta: t("nextStepMineCta") });
  }
  return items;
}
