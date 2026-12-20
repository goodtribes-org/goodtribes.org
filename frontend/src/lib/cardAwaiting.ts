import { prisma } from "@/lib/prisma";
import { getProjectRole, isCardClaimant, isLeadRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { logActivity } from "@/lib/activity";
import { publishToKanban } from "@/lib/redis";
import {
  awaitingState,
  clearFields,
  linkFields,
  markFields,
  type AwaitingLink,
  type AwaitingLinkKind,
  type AwaitingState,
} from "@/lib/cardAwaitingRules";

// "Väntar på beslut" (#845). A marker on a card, like "Behöver hjälp" (and
// with the same rule for who may set it): the card keeps its column, done
// status and tokens. The answer is a link to a decision, a gate decision or a
// poll that already exists in the same project. Nothing here takes, changes
// or votes on a decision: those keep their own paths and rules.

export type AwaitingResult = { ok: true } | { error: "not_found" | "not_allowed" | "done" | "github" | "invalid" | "not_waiting" };

const CARD_SELECT = {
  id: true,
  title: true,
  projectSlug: true,
  assigneeId: true,
  openToPublic: true,
  column: true,
  source: true,
  awaitingDecisionAt: true,
  awaitingDecisionById: true,
  awaitingDecisionNote: true,
  awaitingDecisionId: true,
  awaitingGateDecisionId: true,
  awaitingPollId: true,
  awaitingLinkedAt: true,
  project: { select: { id: true, slug: true, title: true, publishedAt: true, removedAt: true } },
} as const;

type LoadedCard = NonNullable<Awaited<ReturnType<typeof loadCard>>>;

async function loadCard(cardId: string) {
  return prisma.kanbanCard.findUnique({ where: { id: cardId }, select: CARD_SELECT });
}

async function access(card: LoadedCard, userId: string | null) {
  const role = userId ? await getProjectRole(card.project.id, userId) : null;
  const member = !!role && role !== "FOLLOWER";
  const isPublic = !!card.project.publishedAt && !card.project.removedAt;
  return {
    role,
    // Same rule as "Behöver hjälp": a real member, or whoever took the card.
    canWork: !!userId && (member || isCardClaimant(card, userId)),
    // Decisions are read where the Översikt shows them: by anyone who can
    // see the project, so members of a draft and everyone for a published one.
    canRead: !!role || isPublic,
    isLead: isLeadRole(role),
  };
}

const openReactions = { where: { kind: { in: ["QUESTION", "OBJECTION"] as ("QUESTION" | "OBJECTION")[] }, answeredAt: null }, select: { kind: true } } as const;

/** The linked source as it stands now, or null when there is no link. */
async function loadLink(card: LoadedCard): Promise<AwaitingLink | null> {
  const base = `/projects/${card.projectSlug}`;
  if (card.awaitingDecisionId) {
    const d = await prisma.projectDecision.findUnique({
      where: { id: card.awaitingDecisionId },
      select: { id: true, title: true, reactions: openReactions, poll: { select: { id: true, status: true } } },
    });
    if (!d) return null;
    return {
      kind: "decision",
      id: d.id,
      title: d.title,
      openQuestions: d.reactions.filter((r) => r.kind === "QUESTION").length,
      openObjections: d.reactions.filter((r) => r.kind === "OBJECTION").length,
      poll: d.poll,
      href: `${base}/tidslinje?beslut=${d.id}`,
    };
  }
  if (card.awaitingGateDecisionId) {
    const g = await prisma.phaseGateDecision.findUnique({
      where: { id: card.awaitingGateDecisionId },
      select: { id: true, fromPhase: true, reactions: openReactions, poll: { select: { id: true, status: true } } },
    });
    if (!g) return null;
    return {
      kind: "gate",
      id: g.id,
      // The phase; the UI words it ("Fasgrinden efter Idé").
      title: g.fromPhase,
      openQuestions: g.reactions.filter((r) => r.kind === "QUESTION").length,
      openObjections: g.reactions.filter((r) => r.kind === "OBJECTION").length,
      poll: g.poll,
      href: `${base}/tidslinje?grind=${g.id}`,
    };
  }
  if (card.awaitingPollId) {
    const p = await prisma.poll.findUnique({ where: { id: card.awaitingPollId }, select: { id: true, title: true, status: true } });
    if (!p) return null;
    return { kind: "poll", id: p.id, title: p.title, status: p.status, href: `${base}/polls/${p.id}` };
  }
  return null;
}

export type AwaitingView = {
  state: AwaitingState["state"];
  note: string | null;
  since: string | null;
  markedBy: string | null;
  markedByMe: boolean;
  /** Who got the question: the project's leads, by name. */
  askedLeads: string[];
  canWork: boolean;
  canRead: boolean;
  /** The source, without its title or link for someone who may not read it. */
  link: (AwaitingLink & { hidden?: false }) | { kind: AwaitingLinkKind; hidden: true } | null;
  openQuestion: boolean;
  objection: boolean;
  voteClosed: boolean;
};

export async function getAwaitingView(cardId: string, userId: string | null): Promise<AwaitingView | null> {
  const card = await loadCard(cardId);
  if (!card) return null;
  const a = await access(card, userId);
  const [link, leads, marker] = await Promise.all([
    card.awaitingDecisionAt ? loadLink(card) : null,
    prisma.projectMember.findMany({
      // The leads who got the question: never the one who asked.
      where: { projectId: card.project.id, role: { in: [...PROJECT_LEAD_ROLES] }, ...(card.awaitingDecisionById ? { userId: { not: card.awaitingDecisionById } } : {}) },
      select: { user: { select: { name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
    card.awaitingDecisionById ? prisma.user.findUnique({ where: { id: card.awaitingDecisionById }, select: { name: true } }) : null,
  ]);
  const st = awaitingState(card, link);
  const shownLink = link ? (a.canRead ? { ...link, hidden: false as const } : { kind: link.kind, hidden: true as const }) : null;
  return {
    state: st.state,
    note: card.awaitingDecisionNote,
    since: card.awaitingDecisionAt?.toISOString() ?? null,
    markedBy: marker?.name ?? null,
    markedByMe: !!userId && card.awaitingDecisionById === userId,
    askedLeads: leads.map((l) => l.user.name).filter((n): n is string => !!n),
    canWork: a.canWork,
    canRead: a.canRead,
    link: shownLink,
    openQuestion: st.state === "answered" && st.openQuestion,
    objection: st.state === "answered" && st.objection,
    voteClosed: st.state === "answered" && st.voteClosed,
  };
}

export async function markCardAwaitingDecision(cardId: string, userId: string, note: string | null): Promise<AwaitingResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "not_found" };
  if (card.source === "github") return { error: "github" };
  if (card.column === "DONE") return { error: "done" };
  if (!(await access(card, userId)).canWork) return { error: "not_allowed" };

  const data = markFields(card, userId, note, new Date());
  if (Object.keys(data).length === 0) return { ok: true };
  const updated = await prisma.kanbanCard.update({ where: { id: cardId }, data });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });

  if (!card.awaitingDecisionAt) {
    const leads = await prisma.projectMember.findMany({
      where: { projectId: card.project.id, role: { in: [...PROJECT_LEAD_ROLES] }, userId: { not: userId } },
      select: { userId: true },
    });
    for (const lead of leads) {
      await createNotification({
        userId: lead.userId,
        type: "card_awaiting_decision",
        title: `"${card.title}" väntar på ett beslut`,
        body: updated.awaitingDecisionNote ?? undefined,
        url: `/projects/${card.projectSlug}/tasks?card=${card.id}`,
      });
    }
    await logActivity(card.project.id, userId, "card_awaiting_decision", { cardId: card.id, title: card.title });
  }
  return { ok: true };
}

export async function clearCardAwaitingDecision(cardId: string, userId: string): Promise<AwaitingResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "not_found" };
  if (!(await access(card, userId)).canWork) return { error: "not_allowed" };
  if (!card.awaitingDecisionAt) return { ok: true };
  const updated = await prisma.kanbanCard.update({ where: { id: cardId }, data: clearFields() });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });
  await logActivity(card.project.id, userId, "card_awaiting_decision_cleared", { cardId: card.id, title: card.title });
  return { ok: true };
}

/** Does this source exist in the card's own project? */
async function inProject(card: LoadedCard, kind: AwaitingLinkKind, id: string): Promise<boolean> {
  if (kind === "decision") return !!(await prisma.projectDecision.findFirst({ where: { id, projectId: card.project.id }, select: { id: true } }));
  if (kind === "gate") return !!(await prisma.phaseGateDecision.findFirst({ where: { id, projectId: card.project.id }, select: { id: true } }));
  return !!(await prisma.poll.findFirst({ where: { id, projectSlug: card.projectSlug }, select: { id: true } }));
}

/**
 * Link the answer (or remove the link by hand, with null). Only something
 * that already exists in the same project. The one who asked hears about it,
 * without the decision's words.
 */
export async function linkCardAwaitingDecision(cardId: string, userId: string, target: { kind: AwaitingLinkKind; id: string } | null): Promise<AwaitingResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "not_found" };
  const a = await access(card, userId);
  if (!a.canWork || !a.canRead) return { error: "not_allowed" };
  if (!card.awaitingDecisionAt) return { error: "not_waiting" };
  if (target && (!["decision", "gate", "poll"].includes(target.kind) || !(await inProject(card, target.kind, target.id)))) return { error: "invalid" };

  const updated = await prisma.kanbanCard.update({ where: { id: cardId }, data: linkFields(target, new Date()) });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });
  if (target) {
    if (card.awaitingDecisionById && card.awaitingDecisionById !== userId) {
      await createNotification({
        userId: card.awaitingDecisionById,
        type: "card_decision_linked",
        title: `Ett svar är kopplat till "${card.title}"`,
        url: `/projects/${card.projectSlug}/tasks?card=${card.id}`,
      });
    }
    await logActivity(card.project.id, userId, "card_decision_linked", { cardId: card.id, title: card.title, kind: target.kind });
  }
  return { ok: true };
}

export type LinkCandidate = { kind: AwaitingLinkKind; id: string; title: string; date: string };

/** What can be linked: the project's recent decisions, gate decisions and polls. */
export async function linkCandidates(cardId: string, userId: string): Promise<LinkCandidate[]> {
  const card = await loadCard(cardId);
  if (!card) return [];
  const a = await access(card, userId);
  if (!a.canWork || !a.canRead) return [];
  const [decisions, gates, polls] = await Promise.all([
    prisma.projectDecision.findMany({ where: { projectId: card.project.id }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.phaseGateDecision.findMany({ where: { projectId: card.project.id }, select: { id: true, fromPhase: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.poll.findMany({ where: { projectSlug: card.projectSlug }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return [
    ...decisions.map((d) => ({ kind: "decision" as const, id: d.id, title: d.title, date: day(d.createdAt) })),
    ...gates.map((g) => ({ kind: "gate" as const, id: g.id, title: g.fromPhase, date: day(g.createdAt) })),
    ...polls.map((p) => ({ kind: "poll" as const, id: p.id, title: p.title, date: day(p.createdAt) })),
  ];
}

/** Cards in a project waiting for a decision, for "Gäller kortet …" in the decision dialog. */
export async function awaitingCardsIn(projectSlug: string): Promise<{ id: string; title: string; note: string | null }[]> {
  const cards = await prisma.kanbanCard.findMany({
    where: { projectSlug, awaitingDecisionAt: { not: null }, column: { not: "DONE" } },
    select: { id: true, title: true, awaitingDecisionNote: true },
    orderBy: { awaitingDecisionAt: "asc" },
    take: 30,
  });
  return cards.map((c) => ({ id: c.id, title: c.title, note: c.awaitingDecisionNote }));
}

/** For Väntar på mig: cards waiting in these projects, with their state. */
export async function awaitingCardsForWaitingOnMe(userId: string, leadSlugs: string[]) {
  const cards = await prisma.kanbanCard.findMany({
    where: {
      awaitingDecisionAt: { not: null },
      column: { not: "DONE" },
      OR: [{ projectSlug: { in: leadSlugs } }, { awaitingDecisionById: userId }],
    },
    select: CARD_SELECT,
    orderBy: { awaitingDecisionAt: "asc" },
    take: 40,
  });
  return Promise.all(cards.map(async (c) => ({ card: c, state: awaitingState(c, await loadLink(c)) })));
}
