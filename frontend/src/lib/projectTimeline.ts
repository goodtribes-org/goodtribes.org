import { TAKEABLE } from "@/lib/taskScope";
import { isForOthers, isNotWaitedFor } from "@/lib/microTask";
import type { PhaseGateOutcome, ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { workReader } from "@/lib/openWork";
import { swedishDay } from "@/lib/timelineRules";
import { DISPLAY_PHASES, getChecklistForPhase, phaseIndex } from "@/lib/projectPhase";
import { cardPhaseFor, type CardPhase } from "@/lib/phaseWork";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import { getMilestoneTimelineStatus } from "@/lib/roadmap";

// The project timeline (#379): the board's own cards, sorted by phase and
// step instead of by column. No data of its own — a card's phase/stepKey,
// column, assignee and token value already say everything. Done cards show
// who actually got tokens (the ledger), open cards what they're worth. A
// card is opened on the board (/tasks?card=), so there's one truth.

export type TimelinePerson = { id: string; name: string | null; image: string | null };
export type TimelineCard = {
  id: string;
  title: string;
  column: string;
  done: boolean;
  /** What the card pays when it lands in Done. */
  worth: number;
  /** Who got tokens for it (done cards), from the ledger. */
  earned: { person: TimelinePerson; tokens: number }[];
  assignee: TimelinePerson | null;
  due: string | null;
  /** "Läs drömmen" with nobody on it: never waited for. "own": the viewer wrote the dream, so it is for someone else. */
  extra?: "own" | "free";
  /** Nobody has it and anyone may take it, also from outside the team. */
  open?: boolean;
};
// A decision (#380) with its reactions counted: support, and questions or
// objections still waiting for an answer.
export type TimelineDecision = { id: string; title: string; why: string | null; date: string; by: string | null; support: number; objections: number; open: number; /** May be opened by this person: why, and what people answered. */ readable: boolean };
export type TimelineStep = { key: string; done: boolean; here: boolean; cards: TimelineCard[]; decisions: TimelineDecision[] };
export type TimelineGate = { id: string; readable: boolean; outcome: PhaseGateOutcome; note: string | null; date: string; by: string | null; openTaskCount: number | null; support: number; objections: number; open: number; bonus?: TimelineGateBonus | null };
/** The phase bonus a CONTINUE started (#535). */
export type TimelineGateBonus = { status: "PENDING" | "PAID" | "CANCELLED"; dueAt: string; total: number | null };
export type TimelinePhase = {
  phase: CardPhase;
  status: "done" | "current" | "coming";
  /** The phase's planned dates (PhaseTarget, was Färdplanen, #697). */
  start: string | null;
  target: string | null;
  /** The current phase has passed its target date. */
  late: boolean;
  steps: TimelineStep[];
  /** Cards tagged with the phase but with no (or an unknown) step. */
  loose: TimelineCard[];
  looseDecisions: TimelineDecision[];
  gates: TimelineGate[];
  worth: number;
  earned: number;
};
/** A milestone (was on Färdplanen, #697): created and ticked by leads. */
export type TimelineMilestone = { id: string; title: string; due: string | null; status: "done" | "overdue" | "upcoming" };
export type Timeline = {
  phases: TimelinePhase[];
  untagged: TimelineCard[];
  wishlist: number;
  share: { mine: number; total: number };
  milestones: TimelineMilestone[];
};

// What a card is worth: a locked value, or its priority's.
export function cardWorth(card: { lockedTokenValue: number | null; priority: string }): number {
  return card.lockedTokenValue ?? getPriorityTokenValue(card.priority);
}

export type RawCard = {
  extra?: TimelineCard["extra"];
  openToPublic?: boolean;
  id: string;
  title: string;
  column: string;
  phase: ProjectPhase | null;
  stepKey: string | null;
  priority: string;
  lockedTokenValue: number | null;
  dueDate: Date | null;
  assignee: TimelinePerson | null;
  ledger: { tokens: number; reason: string; user: TimelinePerson }[];
};

// A done card also pays small bonuses to whoever created and approved it
// (mintCardCompletion). Those are for creating/approving, not the work, so
// the timeline leaves them out: "+20 ✦" means what the doers got.
const BONUS_REASONS = ["Kortskapare-bonus:", "Godkännande-bonus:"];
export const isWorkPayout = (reason: string) => !BONUS_REASONS.some((b) => reason.startsWith(b));

function toCard(c: RawCard): TimelineCard {
  const byUser = new Map<string, { person: TimelinePerson; tokens: number }>();
  for (const l of c.ledger.filter((x) => isWorkPayout(x.reason))) {
    const e = byUser.get(l.user.id) ?? { person: l.user, tokens: 0 };
    e.tokens += l.tokens;
    byUser.set(l.user.id, e);
  }
  const done = c.column === "DONE";
  return {
    id: c.id,
    title: c.title,
    column: c.column,
    done,
    worth: cardWorth(c),
    earned: done ? [...byUser.values()].filter((e) => e.tokens > 0) : [],
    assignee: c.assignee,
    due: c.dueDate ? c.dueDate.toISOString().slice(0, 10) : null,
    ...(c.extra ? { extra: c.extra } : {}),
    ...(c.openToPublic && !c.assignee && TAKEABLE.includes(c.column) ? { open: true } : {}),
  };
}

const strip = ({ phase: _p, stepKey: _s, ...d }: TimelineDecision & { phase: ProjectPhase | null; stepKey: string | null }): TimelineDecision => d;
const sum = (cards: TimelineCard[], f: (c: TimelineCard) => number) => cards.reduce((n, c) => n + f(c), 0);
const earnedOf = (c: TimelineCard) => c.earned.reduce((n, e) => n + e.tokens, 0);

/** Pure: arranges the cards into phases and steps (unit-tested). */
export function buildTimeline(input: {
  currentPhase: ProjectPhase;
  cards: RawCard[];
  doneKeys: Set<string>;
  gates: (Omit<TimelineGate, "date"> & { fromPhase: ProjectPhase; createdAt: Date })[];
  decisions?: (TimelineDecision & { phase: ProjectPhase | null; stepKey: string | null })[];
  targets?: { phase: ProjectPhase; startDate: Date | null; targetDate: Date | null }[];
  now?: Date;
}): Omit<Timeline, "wishlist" | "share" | "milestones"> {
  const now = input.now ?? new Date();
  const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
  const current = cardPhaseFor(input.currentPhase);
  const committed = input.cards.filter((c) => c.column !== "BACKLOG").map((c) => ({ raw: c, card: toCard(c) }));

  const phases = DISPLAY_PHASES.map((p): TimelinePhase => {
    const phase = p.value as CardPhase;
    const status = phase === current ? "current" : phaseIndex(phase) < phaseIndex(current) ? "done" : "coming";
    const mine = committed.filter((x) => x.raw.phase && cardPhaseFor(x.raw.phase) === phase);
    const keys = getChecklistForPhase(phase).map((i) => i.key);
    // Decisions without a phase belong to the phase the project is in.
    const myDecisions = (input.decisions ?? []).filter((d) => (d.phase ? cardPhaseFor(d.phase) : current) === phase);
    // "Du är här": the first step of the current phase that isn't done.
    const here = status === "current" ? keys.find((k) => !input.doneKeys.has(k)) : undefined;
    const steps = keys.map((key) => ({
      key,
      done: input.doneKeys.has(key),
      here: key === here,
      cards: mine.filter((x) => x.raw.stepKey === key).map((x) => x.card),
      decisions: myDecisions.filter((d) => d.stepKey === key).map(strip),
    }));
    const loose = mine.filter((x) => !x.raw.stepKey || !keys.includes(x.raw.stepKey)).map((x) => x.card);
    const all = mine.map((x) => x.card);
    const gates = input.gates
      .filter((g) => cardPhaseFor(g.fromPhase) === phase)
      .map(({ fromPhase: _f, createdAt, ...g }) => ({ ...g, date: swedishDay(createdAt) }));
    const looseDecisions = myDecisions.filter((d) => !d.stepKey || !keys.includes(d.stepKey)).map(strip);
    // SPRINT is merged into IDEA; a target stored on either counts.
    const target = (input.targets ?? []).find((t) => cardPhaseFor(t.phase) === phase);
    const late = status === "current" && !!target?.targetDate && target.targetDate < now;
    return { phase, status, start: day(target?.startDate), target: day(target?.targetDate), late, steps, loose, looseDecisions, gates, worth: sum(all, (c) => c.worth), earned: sum(all, earnedOf) };
  });

  const untagged = committed.filter((x) => !x.raw.phase).map((x) => x.card);
  return { phases, untagged };
}

export function countReactions(rs: { kind: string; answeredAt: Date | null }[]): { support: number; objections: number; open: number } {
  return {
    support: rs.filter((r) => r.kind === "SUPPORT").length,
    objections: rs.filter((r) => r.kind === "OBJECTION").length,
    open: rs.filter((r) => (r.kind === "OBJECTION" || r.kind === "QUESTION") && !r.answeredAt).length,
  };
}

export async function getProjectTimeline(project: { id: string; slug: string; phase: ProjectPhase }, userId: string | null): Promise<Timeline> {
  const reactionCounts = { select: { kind: true, answeredAt: true } } as const;
  const [cards, wishlist, checklist, autoDone, gates, holdings, decisions, targets, milestones, reader] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { projectSlug: project.slug, source: { not: "github" }, column: { not: "BACKLOG" } },
      orderBy: [{ createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        column: true,
        phase: true,
        stepKey: true,
        priority: true,
        lockedTokenValue: true,
        dueDate: true,
        createdById: true,
        openToPublic: true,
        forMany: true,
        forManyFromId: true,
        assignee: { select: { id: true, name: true, image: true } },
        tokenLedger: { select: { tokens: true, reason: true, user: { select: { id: true, name: true, image: true } } } },
      },
    }),
    prisma.kanbanCard.count({ where: { projectSlug: project.slug, source: { not: "github" }, column: "BACKLOG" } }),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    getAutoDoneKeys(project.id, project.slug),
    prisma.phaseGateDecision.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "asc" }, include: { reactions: reactionCounts, phaseBonus: { select: { status: true, dueAt: true, totalTokens: true } } } }),
    prisma.tokenLedger.groupBy({ by: ["userId"], where: { projectSlug: project.slug }, _sum: { tokens: true } }),
    prisma.projectDecision.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, why: true, phase: true, stepKey: true, createdAt: true, decidedBy: { select: { name: true } }, reactions: reactionCounts },
    }),
    prisma.phaseTarget.findMany({ where: { projectId: project.id }, select: { phase: true, startDate: true, targetDate: true } }),
    prisma.milestone.findMany({
      where: { projectId: project.id },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      select: { id: true, title: true, dueDate: true, status: true },
    }),
    workReader(project.id, userId),
  ]);
  const deciders = gates.length
    ? new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(gates.map((g) => g.decidedById))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]))
    : new Map<string, string | null>();

  // Outside the team a decision is what was decided and when. Why, by whom and
  // what people answered never leaves the server, unless it was made in the open.
  const closed = { readable: false, by: null, support: 0, objections: 0, open: 0 };
  const built = buildTimeline({
    currentPhase: project.phase,
    // Not waited for (NOT_WAITED_FOR): the reading task nobody has taken, and a task open to several with everyone at it.
    cards: cards.map(({ tokenLedger, createdById, forMany, forManyFromId, ...c }) => ({ ...c, ledger: tokenLedger, ...(isNotWaitedFor({ ...c, assigneeId: c.assignee?.id, forMany, forManyFromId }) ? { extra: !c.assignee && isForOthers({ title: c.title, createdById }, userId) ? ("own" as const) : ("free" as const) } : {}) })),
    doneKeys: new Set([...checklist.map((c) => c.itemKey), ...autoDone]),
    gates: gates.map((g) => ({ id: g.id, outcome: g.outcome, note: g.note, by: deciders.get(g.decidedById) ?? null, openTaskCount: g.openTaskCount, fromPhase: g.fromPhase, createdAt: g.createdAt, bonus: g.phaseBonus ? { status: g.phaseBonus.status, dueAt: g.phaseBonus.dueAt.toISOString().slice(0, 10), total: g.phaseBonus.totalTokens } : null, ...countReactions(g.reactions), readable: true, ...(reader.inside ? {} : { openTaskCount: null, bonus: null, ...(reader.reads(g.createdAt) ? {} : { ...closed, note: null }) }) })),
    decisions: decisions.map((d) => ({ id: d.id, title: d.title, why: d.why, phase: d.phase, stepKey: d.stepKey, by: d.decidedBy.name, date: swedishDay(d.createdAt), ...countReactions(d.reactions), ...(reader.reads(d.createdAt) ? { readable: true } : { ...closed, why: null }) })),
    targets,
  });
  const total = holdings.reduce((n, h) => n + Math.max(0, h._sum.tokens ?? 0), 0);
  const mine = userId ? Math.max(0, holdings.find((h) => h.userId === userId)?._sum.tokens ?? 0) : 0;
  return {
    ...built,
    wishlist,
    share: { mine, total },
    milestones: milestones.map((m) => ({ id: m.id, title: m.title, due: m.dueDate ? m.dueDate.toISOString().slice(0, 10) : null, status: getMilestoneTimelineStatus(m.dueDate, m.status) })),
  };
}
