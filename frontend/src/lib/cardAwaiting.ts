import { prisma } from "@/lib/prisma";
import { getProjectRole, isCardClaimant, isLeadRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { canViewDraft } from "@/lib/projectVisibility";
import { createNotification } from "@/lib/notify";
import { logActivity } from "@/lib/activity";
import { publishToKanban } from "@/lib/redis";
import {
  awaitingState,
  clearFields,
  linkColumns,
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

export type AwaitingResult = { ok: true } | { error: "not_found" | "not_allowed" | "done" | "github" | "invalid" | "not_waiting" | "changed" };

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

/** A vote that objections to a decision or a gate started. */
const INTERNAL_VOTE = { OR: [{ decision: { isNot: null } }, { gateDecision: { isNot: null } }] };

type LoadedCard = NonNullable<Awaited<ReturnType<typeof loadCard>>>;

async function loadCard(cardId: string) {
  return prisma.kanbanCard.findUnique({ where: { id: cardId }, select: CARD_SELECT });
}

async function access(card: LoadedCard, userId: string | null) {
  const role = userId ? await getProjectRole(card.project.id, userId) : null;
  const member = !!role && role !== "FOLLOWER";
  const isPublic = !!card.project.publishedAt && !card.project.removedAt;
  // The same gate as the Översikt and the board (notFoundUnlessVisible): a
  // published project is open to all, a draft or removed one only to its real
  // members and site admins. Followers of a draft don't count (Codex, PR #846).
  const canRead = isPublic || (await canViewDraft(card.project.id, userId));
  return {
    role,
    member,
    // Same rule as "Behöver hjälp": a real member, or whoever took the card.
    canWork: canRead && !!userId && (member || isCardClaimant(card, userId)),
    canRead,
    isLead: isLeadRole(role),
  };
}

/** May this person still see the card's project? Checked for every recipient
 *  before a row or a notice carries the card's or project's name. */
async function recipientCanRead(card: { project: { id: string; publishedAt: Date | null; removedAt: Date | null } }, userId: string): Promise<boolean> {
  if (card.project.publishedAt && !card.project.removedAt) return true;
  return canViewDraft(card.project.id, userId);
}

/** The wait the person was looking at is still the one on the card. */
function sameWait(card: { awaitingDecisionAt: Date | null }, waitSince: string | null | undefined): boolean {
  if (waitSince === undefined) return true; // callers that don't know a wait
  if (waitSince === null) return !card.awaitingDecisionAt; // the panel saw no wait
  return !!card.awaitingDecisionAt && card.awaitingDecisionAt.getTime() === new Date(waitSince).getTime();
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
  markedBy: string | null;
  markedByMe: boolean;
  /** Who got the question: the project's leads, by name. Null outside the team. */
  askedLeads: string[] | null;
  canWork: boolean;
  /** A real member: may open "Nytt beslut" in the Översikt. */
  isMember: boolean;
  /** The wait's identity: an answer is only linked to the wait it was meant for. */
  since: string | null;
  link: AwaitingLink | null;
  openQuestion: boolean;
  objection: boolean;
  voteClosed: boolean;
};

export async function getAwaitingView(cardId: string, userId: string | null): Promise<AwaitingView | null> {
  const card = await loadCard(cardId);
  if (!card) return null;
  const a = await access(card, userId);
  // Nothing about the wait (question, names, state) for someone who can't see the project.
  if (!a.canRead) return null;
  const [found, leads, marker] = await Promise.all([
    card.awaitingDecisionAt ? loadLink(card) : null,
    prisma.projectMember.findMany({
      // The leads who got the question: never the one who asked.
      where: { projectId: card.project.id, role: { in: [...PROJECT_LEAD_ROLES] }, ...(card.awaitingDecisionById ? { userId: { not: card.awaitingDecisionById } } : {}) },
      select: { user: { select: { name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
    card.awaitingDecisionById ? prisma.user.findUnique({ where: { id: card.awaitingDecisionById }, select: { name: true } }) : null,
  ]);
  // Questions, objections and the vote they led to stay in the team, and so
  // does what the card waits for, except for the person who asked.
  const markedByMe = !!userId && card.awaitingDecisionById === userId;
  const inside = await canViewDraft(card.project.id, userId);
  const internalVote = !inside && found?.kind === "poll" && (await prisma.poll.count({ where: { id: found.id, ...INTERNAL_VOTE } })) > 0;
  const link = inside || !found ? found : internalVote ? null : found.kind === "poll" ? found : { ...found, openQuestions: 0, openObjections: 0, poll: null };
  const st = awaitingState(internalVote ? { ...card, awaitingLinkedAt: null } : card, link);
  return {
    state: st.state,
    note: inside || markedByMe ? card.awaitingDecisionNote : null,
    since: card.awaitingDecisionAt?.toISOString() ?? null,
    markedBy: inside || markedByMe ? (marker?.name ?? null) : null,
    markedByMe,
    askedLeads: inside || markedByMe ? leads.map((l) => l.user.name).filter((n): n is string => !!n) : null,
    canWork: a.canWork,
    isMember: a.member,
    link,
    openQuestion: st.state === "answered" && st.openQuestion,
    objection: st.state === "answered" && st.objection,
    voteClosed: st.state === "answered" && st.voteClosed,
  };
}

/**
 * Mark a card, or reword the question of the wait the person is looking at
 * (waitSince). A panel that went stale (someone ended the wait and asked
 * something new) gets "changed" and never touches the new question.
 */
export async function markCardAwaitingDecision(
  cardId: string,
  userId: string,
  note: string | null,
  waitSince?: string | null,
  /** The link the person saw while rewording: a link made meanwhile keeps its question (Codex, 5acb6986). */
  expect?: { kind: AwaitingLinkKind; id: string } | null,
): Promise<AwaitingResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "not_found" };
  if (card.source === "github") return { error: "github" };
  if (card.column === "DONE") return { error: "done" };
  if (!(await access(card, userId)).canWork) return { error: "not_allowed" };
  if (!sameWait(card, waitSince)) return { error: "changed" };

  const data = markFields(card, userId, note, new Date());
  if (Object.keys(data).length === 0) return { ok: true };
  const res = await prisma.kanbanCard.updateMany({
    where: { id: cardId, awaitingDecisionAt: card.awaitingDecisionAt, ...(card.awaitingDecisionAt && expect !== undefined ? linkColumns(expect) : {}) },
    data,
  });
  if (res.count === 0) return { error: "changed" };
  const updated = (await prisma.kanbanCard.findUnique({ where: { id: cardId } }))!;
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

export async function clearCardAwaitingDecision(
  cardId: string,
  userId: string,
  waitSince?: string | null,
  /** The link the person saw: ending the wait from a stale panel never removes a newer link (Codex, f5d34da0). */
  expect?: { kind: AwaitingLinkKind; id: string } | null,
): Promise<AwaitingResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "not_found" };
  if (!(await access(card, userId)).canWork) return { error: "not_allowed" };
  if (!card.awaitingDecisionAt) return { ok: true };
  // Only the wait the person saw: a newer question stays (Codex, PR #846).
  if (!sameWait(card, waitSince)) return { error: "changed" };
  const res = await prisma.kanbanCard.updateMany({
    where: { id: cardId, awaitingDecisionAt: card.awaitingDecisionAt, ...(expect !== undefined ? linkColumns(expect) : {}) },
    data: clearFields(),
  });
  if (res.count === 0) return { error: "changed" };
  const updated = (await prisma.kanbanCard.findUnique({ where: { id: cardId } }))!;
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
 * that already exists in the same project. The write is conditional, so a
 * link someone else made in the meantime is never overwritten by accident:
 * - onlyIfUnlinked: only a card with no link yet ("Nytt beslut" never
 *   replaces a link, Codex PR #846),
 * - waitSince: only the wait that was open when the person chose the card,
 *   so a new question never inherits the answer to an old one.
 * The one who asked hears about it, without the decision's words, and is
 * told a vote is under way rather than that an answer exists.
 */
export async function linkCardAwaitingDecision(
  cardId: string,
  userId: string,
  target: { kind: AwaitingLinkKind; id: string } | null,
  opts: {
    onlyIfUnlinked?: boolean;
    waitSince?: string | null;
    /** The link the person saw (null = none). A different link now means someone else got there first. */
    expect?: { kind: AwaitingLinkKind; id: string } | null;
  } = {},
): Promise<AwaitingResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "not_found" };
  const a = await access(card, userId);
  if (!a.canWork) return { error: "not_allowed" };
  if (!card.awaitingDecisionAt) return { error: "not_waiting" };
  if (target && (!["decision", "gate", "poll"].includes(target.kind) || !(await inProject(card, target.kind, target.id)))) return { error: "invalid" };

  const since = opts.waitSince ? new Date(opts.waitSince) : null;
  if (since && Number.isNaN(since.getTime())) return { error: "invalid" };
  const res = await prisma.kanbanCard.updateMany({
    where: {
      id: cardId,
      awaitingDecisionAt: since ?? { not: null },
      ...(opts.onlyIfUnlinked ? linkColumns(null) : {}),
      // Two panels on the same wait: only the link the person saw may be
      // replaced, so a vote linked in the other panel stays (Codex, df571457).
      ...(opts.expect !== undefined ? linkColumns(opts.expect) : {}),
    },
    data: linkFields(target, new Date()),
  });
  if (res.count === 0) return { error: "changed" };
  const updated = await prisma.kanbanCard.findUnique({ where: { id: cardId } });
  if (updated) publishToKanban(card.projectSlug, { action: "updated", card: updated });

  if (target) {
    const after = updated ? await loadLink({ ...card, ...linkColumnsOf(updated) }) : null;
    const voteOpen = awaitingState({ awaitingDecisionAt: card.awaitingDecisionAt, awaitingLinkedAt: new Date() }, after).state === "vote_open";
    if (card.awaitingDecisionById && card.awaitingDecisionById !== userId && (await recipientCanRead(card, card.awaitingDecisionById))) {
      await createNotification({
        userId: card.awaitingDecisionById,
        type: "card_decision_linked",
        title: voteOpen ? `Omröstning pågår om "${card.title}"` : `Ett svar är kopplat till "${card.title}"`,
        url: `/projects/${card.projectSlug}/tasks?card=${card.id}`,
      });
    }
    await logActivity(card.project.id, userId, "card_decision_linked", { cardId: card.id, title: card.title, kind: target.kind });
  }
  return { ok: true };
}

function linkColumnsOf(c: { awaitingDecisionId: string | null; awaitingGateDecisionId: string | null; awaitingPollId: string | null }) {
  return { awaitingDecisionId: c.awaitingDecisionId, awaitingGateDecisionId: c.awaitingGateDecisionId, awaitingPollId: c.awaitingPollId };
}

/**
 * A project poll closed: whoever waits on a card linked to it, directly or
 * through a decision or gate whose vote it was, now has an answer to read.
 */
export async function announcePollClosed(pollId: string): Promise<void> {
  const cards = await prisma.kanbanCard.findMany({
    where: {
      awaitingDecisionAt: { not: null },
      column: { not: "DONE" },
      OR: [{ awaitingPollId: pollId }, { awaitingDecision: { pollId } }, { awaitingGateDecision: { pollId } }],
    },
    select: { id: true, title: true, projectSlug: true, awaitingDecisionById: true, project: { select: { id: true, publishedAt: true, removedAt: true } } },
  });
  for (const c of cards) {
    if (!c.awaitingDecisionById || !(await recipientCanRead(c, c.awaitingDecisionById))) continue;
    await createNotification({
      userId: c.awaitingDecisionById,
      type: "card_decision_linked",
      title: `Omröstningen är avslutad. Svar finns för "${c.title}"`,
      url: `/projects/${c.projectSlug}/tasks?card=${c.id}`,
    });
  }
}

export type LinkCandidate = { kind: AwaitingLinkKind; id: string; title: string; date: string };

/** What can be linked: the project's recent decisions, gate decisions and polls. */
export async function linkCandidates(cardId: string, userId: string): Promise<LinkCandidate[]> {
  const card = await loadCard(cardId);
  if (!card) return [];
  const a = await access(card, userId);
  if (!a.canWork) return [];
  const inside = await canViewDraft(card.project.id, userId);
  const [decisions, gates, polls] = await Promise.all([
    prisma.projectDecision.findMany({ where: { projectId: card.project.id }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.phaseGateDecision.findMany({ where: { projectId: card.project.id }, select: { id: true, fromPhase: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.poll.findMany({ where: { projectSlug: card.projectSlug, ...(inside ? {} : { NOT: INTERNAL_VOTE }) }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return [
    ...decisions.map((d) => ({ kind: "decision" as const, id: d.id, title: d.title, date: day(d.createdAt) })),
    ...gates.map((g) => ({ kind: "gate" as const, id: g.id, title: g.fromPhase, date: day(g.createdAt) })),
    ...polls.map((p) => ({ kind: "poll" as const, id: p.id, title: p.title, date: day(p.createdAt) })),
  ];
}

export type AwaitingCardChoice = { id: string; title: string; note: string | null; since: string };

/**
 * Cards in a project that wait for a decision and have no link yet, for
 * "Vilka frågor besvarar beslutet?" in "Nytt beslut". A card that already
 * has a link (a vote under way, say) is never offered, so a new decision
 * can't replace it. `include` (?kort=) is always there if it qualifies, even
 * past the first ones.
 */
export async function awaitingCardsIn(projectSlug: string, include?: string | null): Promise<AwaitingCardChoice[]> {
  const where = { projectSlug, awaitingDecisionAt: { not: null }, column: { not: "DONE" }, awaitingDecisionId: null, awaitingGateDecisionId: null, awaitingPollId: null };
  const select = { id: true, title: true, awaitingDecisionNote: true, awaitingDecisionAt: true } as const;
  const [cards, extra] = await Promise.all([
    prisma.kanbanCard.findMany({ where, select, orderBy: { awaitingDecisionAt: "asc" }, take: 50 }),
    include ? prisma.kanbanCard.findFirst({ where: { ...where, id: include }, select }) : null,
  ]);
  const all = extra && !cards.some((c) => c.id === extra.id) ? [extra, ...cards] : cards;
  return all.map((c) => ({ id: c.id, title: c.title, note: c.awaitingDecisionNote, since: c.awaitingDecisionAt!.toISOString() }));
}

/** For Väntar på mig: cards waiting in these projects, with their state. */
/** Rows shown per side; the totals count past it. */
const LIST_MAX = 50;

/** limit null = every relevant card ("Visa alla", Codex: card 1 001). */
export async function awaitingCardsForWaitingOnMe(userId: string, leadSlugs: string[], limit: number | null = LIST_MAX) {
  // Choose the relevant cards in the query itself, before any limit, so a
  // pile of irrelevant ones can't hide the one that matters (Codex, df571457).
  // Leads: no answer yet = no link, or a linked vote still open.
  // The one who asked: an answer = a link and no open vote.
  const open = { awaitingDecisionAt: { not: null }, column: { not: "DONE" } };
  const voteOpen = { is: { status: "open" as const } };
  const noOpenVote = { OR: [{ pollId: null }, { poll: { is: { status: "closed" as const } } }] };
  const leadWhere = {
    ...open,
    projectSlug: { in: leadSlugs },
    NOT: { awaitingDecisionById: userId },
    OR: [
      linkColumns(null),
      { awaitingPoll: voteOpen },
      { awaitingDecision: { is: { poll: voteOpen } } },
      { awaitingGateDecision: { is: { poll: voteOpen } } },
    ],
  };
  // The one who asked, only in a project they can still see (published and
  // not removed, or a real member): also in the query, before the limit.
  const markerWhere = {
    ...open,
    awaitingDecisionById: userId,
    project: { OR: [{ publishedAt: { not: null }, removedAt: null }, { members: { some: { userId, role: { not: "FOLLOWER" as const } } } }] },
    OR: [
      { awaitingPoll: { is: { status: "closed" as const } } },
      { awaitingDecision: { is: noOpenVote } },
      { awaitingGateDecision: { is: noOpenVote } },
    ],
  };
  const [asLead, asMarker, leadTotal, markerTotal] = await Promise.all([
    leadSlugs.length ? prisma.kanbanCard.findMany({ where: leadWhere, select: CARD_SELECT, orderBy: { awaitingDecisionAt: "asc" }, take: limit ?? undefined }) : [],
    prisma.kanbanCard.findMany({ where: markerWhere, select: CARD_SELECT, orderBy: { awaitingDecisionAt: "asc" }, take: limit ?? undefined }),
    // The number counts every relevant card, also past the rows shown (Codex: 201).
    leadSlugs.length ? prisma.kanbanCard.count({ where: leadWhere }) : 0,
    prisma.kanbanCard.count({ where: markerWhere }),
  ]);
  // Someone who lost access to a project (removed, say) gets no row from it.
  const readable = await Promise.all(asMarker.map((c) => recipientCanRead(c, userId)));
  const cards = [...asLead, ...asMarker.filter((_, i) => readable[i])];
  return { totals: { awaiting: leadTotal, answered: markerTotal }, cards: await Promise.all(cards.map(async (c) => ({ card: c, state: awaitingState(c, await loadLink(c)) }))) };
}
