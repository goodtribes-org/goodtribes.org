import { prisma } from "@/lib/prisma";
import { decisionHref, gateTitle } from "@/lib/decisions";
import { openContactResponsesWhere } from "@/lib/projectFormRules";

// Inkorgen (#475, from Linear's Triage): what has come in from outside and
// waits for a lead's answer, gathered on one page instead of four. No data of
// its own — every row is a pending row somewhere else, and every answer goes
// through that thing's own action (respondToJoinRequest, chooseOffer /
// declineOffer, the change review, the decision dialog), so membership,
// token and notification rules stay where they are. No status, no SLA: a row
// that has waited a week is only marked, calmly.

export const WAITING_LONG_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

type Person = { id: string; name: string | null; image: string | null };

export type InboxItem =
  | { kind: "join"; id: string; at: Date; who: Person; message: string | null }
  | { kind: "offer"; id: string; at: Date; who: Person; task: { id: string; title: string }; answer: string | null; message: string | null }
  | { kind: "revision"; id: string; at: Date; who: Person; field: string; href: string }
  | { kind: "reaction"; id: string; at: Date; who: Person; reaction: "QUESTION" | "OBJECTION"; text: string | null; decision: string; href: string; target: { decisionId: string } | { gateDecisionId: string } }
  // Formulär (#477): an answer that left an e-mail address, until a lead marks it handled.
  | { kind: "form"; id: string; at: Date; who: Person; email: string; form: { id: string; title: string }; href: string };

export function isWaitingLong(at: Date, now: number): boolean {
  return now - at.getTime() >= WAITING_LONG_DAYS * DAY;
}

// Oldest first: whoever has waited longest gets an answer first.
export function sortInbox(items: InboxItem[]): InboxItem[] {
  return [...items].sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id));
}

const person = { select: { id: true, name: true, image: true } } as const;

// Questions and objections nobody has answered yet, on the project's own
// decisions and phase-gate decisions. The viewer's own aren't theirs to answer.
function openReactionsWhere(projectId: string, viewerId: string) {
  return {
    kind: { in: ["QUESTION", "OBJECTION"] as ("QUESTION" | "OBJECTION")[] },
    answeredAt: null,
    userId: { not: viewerId },
    OR: [{ decision: { projectId } }, { gateDecision: { projectId } }],
  };
}

// Sign-ups on first tasks that still nobody has: a card someone already got
// is no longer a question for the lead.
function openOffersWhere(projectSlug: string) {
  return { status: "PENDING" as const, card: { projectSlug, assigneeId: null } };
}

export async function loadProjectInbox(project: { id: string; slug: string }, viewerId: string): Promise<InboxItem[]> {
  const [joins, offers, revisions, reactions, formResponses] = await Promise.all([
    prisma.projectJoinRequest.findMany({
      where: { projectId: project.id, status: "pending" },
      select: { id: true, message: true, createdAt: true, user: person },
    }),
    prisma.taskOffer.findMany({
      where: openOffersWhere(project.slug),
      select: { id: true, answer: true, message: true, createdAt: true, user: person, card: { select: { id: true, title: true } } },
    }),
    prisma.projectRevision.findMany({
      where: { projectId: project.id, status: "PENDING" },
      select: { id: true, field: true, createdAt: true, author: person },
    }),
    prisma.decisionReaction.findMany({
      where: openReactionsWhere(project.id, viewerId),
      select: {
        id: true, kind: true, text: true, createdAt: true, decisionId: true, gateDecisionId: true, user: person,
        decision: { select: { title: true } },
        gateDecision: { select: { fromPhase: true, outcome: true } },
      },
    }),
    prisma.projectFormResponse.findMany({
      where: openContactResponsesWhere(project.id),
      select: { id: true, name: true, email: true, createdAt: true, form: { select: { id: true, title: true } } },
    }),
  ]);

  return sortInbox([
    ...joins.map((j): InboxItem => ({ kind: "join", id: j.id, at: j.createdAt, who: j.user, message: j.message })),
    ...offers.map((o): InboxItem => ({ kind: "offer", id: o.id, at: o.createdAt, who: o.user, task: o.card, answer: o.answer, message: o.message })),
    ...revisions.map((r): InboxItem => ({ kind: "revision", id: r.id, at: r.createdAt, who: r.author, field: r.field, href: `/projects/${project.slug}/changes` })),
    ...reactions.map((r): InboxItem => ({
      kind: "reaction",
      target: r.decisionId ? { decisionId: r.decisionId } : { gateDecisionId: r.gateDecisionId! },
      id: r.id,
      at: r.createdAt,
      who: r.user,
      reaction: r.kind as "QUESTION" | "OBJECTION",
      text: r.text,
      decision: r.decision?.title ?? (r.gateDecision ? gateTitle(r.gateDecision.fromPhase, r.gateDecision.outcome) : ""),
      href: decisionHref(project.slug, r.decisionId ? { decisionId: r.decisionId } : { gateDecisionId: r.gateDecisionId! }),
    })),
    ...formResponses.map((f): InboxItem => ({
      kind: "form",
      id: f.id,
      at: f.createdAt,
      who: { id: "", name: f.name, image: null },
      email: f.email!,
      form: f.form,
      href: `/projects/${project.slug}/formular/${f.form.id}?tab=answers`,
    })),
  ]);
}

// The number on the menu entry: the same sources, counted only.
// What the inbox holds beyond what Att göra already lists on its own rows
// (join requests and proposals): sign-ups on first tasks, open questions and
// objections, and form answers to handle. Att göra shows it as one row per
// project (målbilden, steg B, #687), leading here.
export async function countInboxBeyondTodos(project: { id: string; slug: string }, viewerId: string): Promise<number> {
  const counts = await Promise.all([
    prisma.taskOffer.count({ where: openOffersWhere(project.slug) }),
    prisma.decisionReaction.count({ where: openReactionsWhere(project.id, viewerId) }),
    prisma.projectFormResponse.count({ where: openContactResponsesWhere(project.id) }),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

export async function countProjectInbox(project: { id: string; slug: string }, viewerId: string): Promise<number> {
  const counts = await Promise.all([
    prisma.projectJoinRequest.count({ where: { projectId: project.id, status: "pending" } }),
    prisma.taskOffer.count({ where: openOffersWhere(project.slug) }),
    prisma.projectRevision.count({ where: { projectId: project.id, status: "PENDING" } }),
    prisma.decisionReaction.count({ where: openReactionsWhere(project.id, viewerId) }),
    prisma.projectFormResponse.count({ where: openContactResponsesWhere(project.id) }),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}
