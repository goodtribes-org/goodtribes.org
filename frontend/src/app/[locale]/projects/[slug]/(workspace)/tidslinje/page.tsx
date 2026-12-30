export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { isCommercialLegalType } from "@/lib/legalType";
import { getProjectTimeline } from "@/lib/projectTimeline";
import { settlePhaseBonuses } from "@/lib/phaseBonus";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { stepKeysFor } from "@/lib/phaseWork";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import { workReader } from "@/lib/openWork";
import { awaitingCardsIn } from "@/lib/cardAwaiting";
import { getTimelineEvents, lastVisitBefore } from "@/lib/timelineEvents";
import { pageColor } from "@/lib/projectColor";
import TimelineView from "./TimelineView";
import StewardshipHistory from "@/components/StewardshipHistory";

// The project timeline (#379): the board's cards by phase and step, with
// what each is worth in tokens. See lib/projectTimeline.ts.

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectTimeline" }),
  ]);
  if (!project) return {};
  return { title: t("pageTitle", { projectTitle: project.title }) };
}

export default async function TimelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; locale: string }>;
  searchParams: Promise<{ beslut?: string; grind?: string; kort?: string; vy?: string }>;
}) {
  const { slug, locale } = await params;
  const { beslut, grind, kort, vy } = await searchParams;
  await notFoundUnlessVisible(slug);
  const [session, project, t] = await Promise.all([
    auth(),
    prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, phase: true, legalType: true, storyColor: true, sdgGoals: true } }),
    getTranslations({ locale, namespace: "ProjectTimeline" }),
  ]);
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  // Due phase bonuses are paid before the timeline shows them (#535).
  await settlePhaseBonuses(project.id);
  const [timeline, role] = await Promise.all([getProjectTimeline(project, userId), userId ? getProjectRole(project.id, userId) : null]);
  // A link from a notification or the coach opens that decision.
  const initialTarget = beslut ? { decisionId: beslut } : grind ? { gateDecisionId: grind } : null;
  const isMember = !!role && role !== "FOLLOWER";
  // The team (and site admins) can open a decision; others see what was decided and when.
  const reader = await workReader(project.id, userId);
  const [weeks, visit] = await Promise.all([getTimelineEvents(project, locale, reader), isMember && userId ? lastVisitBefore(project.id, userId) : null]);
  const color = pageColor(project);
  // Cards waiting for a decision (#845): a new decision can answer them.
  const awaitingCards = isMember ? await awaitingCardsIn(project.slug, kort) : [];
  // "?kort=<id>" from a card's panel opens "Nytt beslut" with that card ticked.
  const answerCard = kort && awaitingCards.some((c) => c.id === kort) ? kort : null;

  return (
    <div data-timeline className="mx-auto w-full max-w-[1080px] in-[[data-one]]:max-w-none in-[[data-one]]:pt-3 in-[[data-one]]:sm:px-2 in-[[data-one]]:sm:pt-5" style={{ "--c": color, "--t": `color-mix(in oklab, ${color} 12%, white)` } as React.CSSProperties}>
      <WorkspacePageHeader title={t("heading")} help={t("helpText")} />
      <TimelineView
        slug={slug}
        timeline={timeline}
        commercial={isCommercialLegalType(project.legalType)}
        isMember={isMember}
        isLead={isLeadRole(role)}
        projectId={project.id}
        currentSteps={stepKeysFor(project.phase)}
        initialTarget={reader.inside || !!reader.openFrom ? initialTarget : null}
        canOpen={reader.inside || !!reader.openFrom}
        awaitingCards={awaitingCards}
        answerCard={answerCard}
        weeks={{ ...weeks, since: visit?.since?.toISOString() ?? null, me: userId }}
        initialView={vy === "steg" ? "steps" : "weeks"}
      />
      {/* Who passed the project on or took it away, and why (steg 17): members only. */}
      {role && role !== "FOLLOWER" && <StewardshipHistory projectId={project.id} locale={locale} />}
    </div>
  );
}
