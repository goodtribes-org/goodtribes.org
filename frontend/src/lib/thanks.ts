import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { PROJECT_PHASE_LABEL, toDisplayPhase } from "@/lib/projectPhase";
import { prisma } from "@/lib/prisma";

// "♥ Tacka": a one-click thank-you for something in the feed. It is stored as
// a Kudos (prisma/schema/community.prisma) tied to the feed item through
// targetType/targetId, so it shows up and counts with every other kudos.
// Everything here works from the item and resolves the person and context
// server-side, so a client can never choose who gets thanked.

export const THANKABLE_TYPES = ["project", "milestone", "blogPost", "activityEvent", "phaseGate"] as const;
export type ThankableType = (typeof THANKABLE_TYPES)[number];

export function isThankableType(t: string): t is ThankableType {
  return (THANKABLE_TYPES as readonly string[]).includes(t);
}

// Who did it, where it lives, and what it was — `kind` picks the sentence for
// the kudos message and notification, the rest fills it in.
export type ThanksTarget = {
  recipientId: string;
  href: string;
  projectId: string | null;
  kind: "startedProject" | "reachedMilestone" | "wroteBlogPost" | "completedTask" | "joinedProject" | "contributed" | "passedPhase";
  project?: string;
  title?: string;
};

export async function resolveThanksTarget(targetType: ThankableType, targetId: string): Promise<ThanksTarget | null> {
  switch (targetType) {
    case "project": {
      const p = await prisma.project.findFirst({ where: { id: targetId, ...PUBLIC_PROJECT_WHERE }, select: { id: true, ownerId: true, slug: true, title: true } });
      return p && { recipientId: p.ownerId, href: `/projects/${p.slug}`, projectId: p.id, kind: "startedProject", project: p.title };
    }
    case "milestone": {
      const m = await prisma.milestone.findUnique({
        where: { id: targetId },
        select: { createdById: true, title: true, project: { select: { id: true, slug: true, title: true, hiddenAt: true } } },
      });
      if (!m || m.project.hiddenAt) return null;
      return {
        recipientId: m.createdById, href: `/projects/${m.project.slug}/calendar#milestone-${targetId}`,
        projectId: m.project.id, kind: "reachedMilestone", project: m.project.title, title: m.title,
      };
    }
    case "blogPost": {
      const b = await prisma.blogPost.findUnique({
        where: { id: targetId },
        select: { authorId: true, title: true, body: true, projectSlug: true, project: { select: { id: true, title: true, hiddenAt: true } } },
      });
      if (!b || b.project?.hiddenAt) return null;
      // A project update (#469) may have no title; its opening words stand in.
      return {
        recipientId: b.authorId, href: `/projects/${b.projectSlug}/uppdateringar/${targetId}`,
        projectId: b.project?.id ?? null, kind: "wroteBlogPost", project: b.project?.title, title: b.title || (b.body.length > 60 ? `${b.body.slice(0, 59)}…` : b.body),
      };
    }
    case "activityEvent": {
      const a = await prisma.activityEvent.findUnique({
        where: { id: targetId },
        select: { userId: true, type: true, payload: true, project: { select: { id: true, slug: true, title: true, hiddenAt: true } } },
      });
      if (!a || !a.project || a.project.hiddenAt) return null;
      const { title, cardId } = (a.payload ?? {}) as { title?: string; cardId?: string };
      const kind = a.type === "task_completed" && title ? "completedTask" : a.type === "member_joined" ? "joinedProject" : "contributed";
      // The event is by whoever moved the card to Done, often the lead who
      // approved it. The thanks are for the one who did the work.
      const card = kind === "completedTask" && cardId ? await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { assigneeId: true } }) : null;
      return { recipientId: card?.assigneeId ?? a.userId, href: `/projects/${a.project.slug}`, projectId: a.project.id, kind, project: a.project.title, title };
    }
    case "phaseGate": {
      // Månadens framsteg (#537): a published project went on from a phase.
      // The thanks reach whoever took the decision for the team.
      const g = await prisma.phaseGateDecision.findFirst({
        where: { id: targetId, outcome: "CONTINUE", project: PUBLIC_PROJECT_WHERE },
        select: { decidedById: true, fromPhase: true, project: { select: { id: true, slug: true, title: true } } },
      });
      if (!g) return null;
      return { recipientId: g.decidedById, href: `/projects/${g.project.slug}`, projectId: g.project.id, kind: "passedPhase", project: g.project.title, title: PROJECT_PHASE_LABEL[toDisplayPhase(g.fromPhase)] ?? g.fromPhase };
    }
  }
}

// Thanks per feed item, and which of them the viewer has already thanked —
// for the "♥ Tacka" buttons on a list of items. Keys are `${type}:${id}`.
export async function getThanksState(items: { targetType: string; targetId: string }[], viewerId: string | null) {
  const counts = new Map<string, number>();
  const thanked = new Set<string>();
  const relevant = items.filter((t) => isThankableType(t.targetType));
  if (relevant.length === 0) return { counts, thanked };

  const or = relevant.map((t) => ({ targetType: t.targetType, targetId: t.targetId }));
  const [groups, mine] = await Promise.all([
    prisma.kudos.groupBy({ by: ["targetType", "targetId"], where: { OR: or }, _count: true }),
    viewerId
      ? prisma.kudos.findMany({ where: { fromUserId: viewerId, OR: or }, select: { targetType: true, targetId: true } })
      : Promise.resolve([]),
  ]);
  for (const g of groups) counts.set(`${g.targetType}:${g.targetId}`, g._count);
  for (const m of mine) thanked.add(`${m.targetType}:${m.targetId}`);
  return { counts, thanked };
}
