import { prisma } from "@/lib/prisma";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";
import { objectionsWaitingFor } from "@/lib/decisions";
import { awaitingCardsForWaitingOnMe } from "@/lib/cardAwaiting";
import { waitingRoleFor } from "@/lib/cardAwaitingRules";
import { buildWaiting, type WaitingRow } from "@/lib/waitingOnMeRules";
import { ownWorkWhere } from "@/lib/ownApproval";

// Väntar på mig (#776): the rows behind Mitt GT's panel. Every row links to
// the same object as before (the card, the request, the decision) and is gone
// once the person has answered. No new data, only reads.
const MAX_PER_KIND = 20;

/** opts.all: every waiting card, not just the first ones ("Visa alla", Codex: card 51). */
export async function getWaitingOnMe(userId: string, email: string | null | undefined, now = new Date(), opts: { all?: boolean } = {}) {
  const live = { hiddenAt: null, archivedAt: null, removedAt: null };
  const memberships = await prisma.projectMember.findMany({
    where: { userId, role: { not: "FOLLOWER" }, project: live },
    select: { role: true, mayApproveOwn: true, project: { select: { id: true, slug: true, title: true, ownerId: true } } },
  });
  const lead = memberships.filter((m) => (PROJECT_LEAD_ROLES as string[]).includes(m.role)).map((m) => m.project);
  const leadIds = lead.map((p) => p.id);
  const leadSlugs = lead.map((p) => p.slug);
  // Work waiting for me to approve: never what I can only hand in (#1113).
  const ownForOthers = memberships.filter((m) => !m.mayApproveOwn && m.project.ownerId !== userId).map((m) => m.project.slug);
  const toApprove = { projectSlug: { in: leadSlugs }, column: "REVIEW" as const, OR: [{ assigneeId: null }, { assigneeId: { not: userId } }], NOT: { AND: [{ projectSlug: { in: ownForOthers } }, ownWorkWhere(userId)] } };
  const memberSlugs = memberships.map((m) => m.project.slug);
  const titleOf = new Map(memberships.map((m) => [m.project.slug, m.project.title]));
  const titleById = new Map(memberships.map((m) => [m.project.id, m.project]));

  const [reviews, offers, joins, proposals, polls, objections, invites, helps, awaiting] = await Promise.all([
    // Work someone else did, waiting for a lead's approval.
    leadSlugs.length
      ? prisma.kanbanCard.findMany({
          where: toApprove,
          select: { id: true, title: true, projectSlug: true, updatedAt: true },
          orderBy: { updatedAt: "asc" },
          take: MAX_PER_KIND,
        })
      : [],
    leadSlugs.length
      ? prisma.taskOffer.findMany({
          where: { status: "PENDING", card: { projectSlug: { in: leadSlugs } } },
          select: { id: true, createdAt: true, user: { select: { name: true } }, card: { select: { id: true, title: true, projectSlug: true } } },
          orderBy: { createdAt: "asc" },
          take: MAX_PER_KIND,
        })
      : [],
    leadIds.length
      ? prisma.projectJoinRequest.findMany({
          where: { projectId: { in: leadIds }, status: "pending" },
          select: { id: true, createdAt: true, projectId: true, user: { select: { name: true } } },
          orderBy: { createdAt: "asc" },
          take: MAX_PER_KIND,
        })
      : [],
    leadIds.length
      ? prisma.projectRevision.groupBy({ by: ["projectId"], where: { projectId: { in: leadIds }, status: "PENDING" }, _count: { _all: true }, _min: { createdAt: true } })
      : [],
    // An open vote in a project I'm in, that I haven't voted in.
    memberSlugs.length
      ? prisma.poll.findMany({
          where: { projectSlug: { in: memberSlugs }, status: "open", votes: { none: { userId } }, OR: [{ deadline: null }, { deadline: { gt: now } }] },
          select: { id: true, title: true, projectSlug: true, createdAt: true },
          orderBy: { createdAt: "asc" },
          take: MAX_PER_KIND,
        })
      : [],
    objectionsWaitingFor(userId),
    // An invitation to my address that I haven't used: a request, never a duty.
    email
      ? prisma.projectInvite.findMany({
          where: { email: { equals: email, mode: "insensitive" }, usedAt: null, declinedAt: null, expiresAt: { gt: now }, project: live },
          select: { id: true, token: true, createdAt: true, projectId: true, project: { select: { slug: true, title: true } } },
          orderBy: { createdAt: "asc" },
          take: MAX_PER_KIND,
        })
      : [],
    // A card someone marked "Behöver hjälp" in a project I lead (#840): the
    // notice reached the leads, now it also waits here until it's cleared.
    leadSlugs.length
      ? prisma.kanbanCard.findMany({
          where: { projectSlug: { in: leadSlugs }, needsHelpAt: { not: null }, column: { not: "DONE" } },
          select: { id: true, title: true, projectSlug: true, needsHelpAt: true },
          orderBy: { needsHelpAt: "asc" },
          take: MAX_PER_KIND,
        })
      : [],
    // A card waiting for a decision (#845): the leads until an answer is
    // linked, then the one who asked (also in a project they don't lead).
    awaitingCardsForWaitingOnMe(userId, leadSlugs, opts.all ? null : undefined),
  ]);

  const leadSet = new Set(leadSlugs);
  const awaitingRows: WaitingRow[] = awaiting.cards.flatMap(({ card, state }) => {
    const role = waitingRoleFor(state, { userId, isLead: leadSet.has(card.projectSlug) }, card.awaitingDecisionById);
    if (!role) return [];
    const kind = role === "lead" ? ("awaiting" as const) : ("answered" as const);
    return [{ key: `${kind}:${card.id}`, kind, title: card.title, project: card.project.title, href: `/projects/${card.projectSlug}/tasks?card=${card.id}`, at: card.awaitingDecisionAt ?? now }];
  });

  const rows: WaitingRow[] = [
    ...awaitingRows,
    ...helps.map((c) => ({ key: `help:${c.id}`, kind: "help" as const, title: c.title, project: titleOf.get(c.projectSlug) ?? "", href: `/projects/${c.projectSlug}/tasks?card=${c.id}`, at: c.needsHelpAt ?? now })),
    ...reviews.map((c) => ({ key: `review:${c.id}`, kind: "review" as const, title: c.title, project: titleOf.get(c.projectSlug) ?? "", href: `/projects/${c.projectSlug}/tasks?card=${c.id}`, at: c.updatedAt })),
    ...offers.map((o) => ({ key: `offer:${o.id}`, kind: "offer" as const, title: `${o.card.title}${o.user.name ? ` · ${o.user.name}` : ""}`, project: titleOf.get(o.card.projectSlug) ?? "", href: `/projects/${o.card.projectSlug}/tasks?card=${o.card.id}`, at: o.createdAt })),
    ...joins.flatMap((j) => {
      const p = titleById.get(j.projectId);
      return p ? [{ key: `join:${j.id}`, kind: "join" as const, title: j.user.name ?? "", project: p.title, href: `/projects/${p.slug}/members`, at: j.createdAt }] : [];
    }),
    ...proposals.flatMap((r) => {
      const p = titleById.get(r.projectId);
      return p ? [{ key: `proposals:${p.id}`, kind: "proposals" as const, title: "", project: p.title, href: `/projects/${p.slug}/changes`, count: r._count._all, at: r._min.createdAt ?? now }] : [];
    }),
    ...polls.map((p) => ({ key: `poll:${p.id}`, kind: "poll" as const, title: p.title, project: titleOf.get(p.projectSlug) ?? "", href: `/projects/${p.projectSlug}/polls`, at: p.createdAt })),
    ...objections.map((o) => ({ key: `objection:${o.id}`, kind: "objection" as const, title: o.decision, project: o.project, href: o.href, at: now })),
    // Not if I'm already in the project.
    ...invites
      .filter((i) => !titleById.has(i.projectId))
      .map((i) => ({ key: `invite:${i.id}`, kind: "invite" as const, title: "", project: i.project.title, href: `/invite/${i.token}`, at: i.createdAt })),
  ];
  // The rows stop at MAX_PER_KIND; the number counts every one (Codex: 21 of 22).
  const full = (n: number) => n >= MAX_PER_KIND;
  const [reviewCount, offerCount, joinCount, pollCount] = await Promise.all([
    full(reviews.length) ? prisma.kanbanCard.count({ where: toApprove }) : reviews.length,
    full(offers.length) ? prisma.taskOffer.count({ where: { status: "PENDING", card: { projectSlug: { in: leadSlugs } } } }) : offers.length,
    full(joins.length) ? prisma.projectJoinRequest.count({ where: { projectId: { in: leadIds }, status: "pending" } }) : joins.length,
    full(polls.length) ? prisma.poll.count({ where: { projectSlug: { in: memberSlugs }, status: "open", votes: { none: { userId } }, OR: [{ deadline: null }, { deadline: { gt: now } }] } }) : polls.length,
  ]);
  return buildWaiting(rows, { review: reviewCount, offer: offerCount, join: joinCount, poll: pollCount, ...awaiting.totals });
}

export type WaitingOnMe = Awaited<ReturnType<typeof getWaitingOnMe>>;
