import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { createNotification } from "@/lib/notify";
import { logStewardship } from "@/lib/stewardship";
import { announcePollClosed } from "@/lib/cardAwaiting";
import { decisionHref, tokenHoldings } from "@/lib/decisions";
import {
  checkVeto,
  isFounderVetoMode,
  mayChangeVeto,
  vetoChoices,
  vetoHolds,
  VETO_REASON_MAX,
  type FounderVetoMode,
  type VetoCheck,
} from "@/lib/founderVetoRules";

// The log keeps words, not codes (it is read as it was written).
const VETO_WORDS: Record<FounderVetoMode, string> = { NONE: "inget veto", WHILE_MAJORITY: "veto så länge grundaren gjort mest av arbetet", ALWAYS: "veto alltid" };

// Grundarens veto (#917): reading the founder's choice, loosening it, and
// pushing a decision through against a vote. Rules in founderVetoRules.ts.

export type FounderVetoState = {
  mode: FounderVetoMode;
  founderId: string;
  /** The veto applies right now (WHILE_MAJORITY: the founder holds more than half). */
  holds: boolean;
  founderTokens: number;
  totalTokens: number;
};

export async function getFounderVetoState(project: { id: string; slug: string; ownerId: string; founderVeto: FounderVetoMode }): Promise<FounderVetoState> {
  const holdings = await tokenHoldings(project.slug);
  const totalTokens = [...holdings.values()].reduce((n, v) => n + Math.max(0, v), 0);
  const founderTokens = holdings.get(project.ownerId) ?? 0;
  return {
    mode: project.founderVeto,
    founderId: project.ownerId,
    holds: vetoHolds(project.founderVeto, founderTokens, totalTokens),
    founderTokens,
    totalTokens,
  };
}

/** Someone other than the founder (and not an agent) has joined as a real member. */
async function othersJoined(projectId: string, founderId: string): Promise<boolean> {
  const [members, agents] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId, role: { not: "FOLLOWER" }, userId: { not: founderId } }, select: { userId: true } }),
    agentUserIds(),
  ]);
  return members.some((m) => !agents.has(m.userId));
}

/** What the founder can choose now, and whether they may still change it either way (a draft nobody else has joined). */
export async function founderVetoChoices(project: { id: string; ownerId: string; founderVeto: FounderVetoMode; publishedAt: Date | null }): Promise<{ choices: FounderVetoMode[]; freeChoice: boolean }> {
  const ctx = { isDraft: !project.publishedAt, othersJoined: await othersJoined(project.id, project.ownerId) };
  return { choices: vetoChoices(project.founderVeto, ctx), freeChoice: ctx.isDraft && !ctx.othersJoined };
}

export type SetVetoResult = { ok: true } | { ok: false; reason: "not_found" | "not_founder" | "invalid" | "not_allowed" };

/** The founder loosens their veto (or, in a draft nobody else has joined, changes it). */
export async function setFounderVeto(userId: string, projectSlug: string, to: unknown): Promise<SetVetoResult> {
  if (!isFounderVetoMode(to)) return { ok: false, reason: "invalid" };
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true, slug: true, title: true, ownerId: true, founderVeto: true, publishedAt: true } });
  if (!project) return { ok: false, reason: "not_found" };
  if (project.ownerId !== userId) return { ok: false, reason: "not_founder" };
  const ctx = { isDraft: !project.publishedAt, othersJoined: await othersJoined(project.id, project.ownerId) };
  if (!mayChangeVeto(project.founderVeto, to, ctx)) return { ok: false, reason: "not_allowed" };
  // Only from the value we read: a second tab can't tighten it in between.
  const changed = await prisma.project.updateMany({ where: { id: project.id, founderVeto: project.founderVeto }, data: { founderVeto: to } });
  if (!changed.count) return { ok: false, reason: "not_allowed" };
  await logStewardship({ project, kind: "VETO_CHANGED", actorId: userId, reason: `${VETO_WORDS[project.founderVeto]} → ${VETO_WORDS[to]}` });
  return { ok: true };
}

export type UseVetoResult = { ok: true } | { ok: false; reason: Extract<VetoCheck, { ok: false }>["reason"] | "not_found" | "too_long" };

/**
 * The founder pushes a decision through against the vote it went to: the
 * decision stands, an open vote closes, open questions and objections count
 * as answered, and the team hears why. Kept as a VETO reaction, so it shows
 * in the decision's history and can't be undone quietly.
 */
export async function applyFounderVeto(userId: string, decisionId: string, reasonRaw: unknown): Promise<UseVetoResult> {
  const reason = typeof reasonRaw === "string" ? reasonRaw.trim() : "";
  if (reason.length > VETO_REASON_MAX) return { ok: false, reason: "too_long" };
  const d = await prisma.projectDecision.findUnique({
    where: { id: decisionId },
    select: {
      title: true,
      poll: { select: { id: true, status: true } },
      project: { select: { id: true, slug: true, title: true, ownerId: true, founderVeto: true } },
      reactions: { where: { kind: "VETO" }, select: { id: true }, take: 1 },
    },
  });
  if (!d) return { ok: false, reason: "not_found" };
  const state = await getFounderVetoState(d.project);
  const check = checkVeto({
    isFounder: d.project.ownerId === userId,
    mode: state.mode,
    founderTokens: state.founderTokens,
    totalTokens: state.totalTokens,
    hasVote: !!d.poll,
    alreadyVetoed: d.reactions.length > 0,
    reason,
  });
  if (!check.ok) return check;

  const now = new Date();
  const closesVote = d.poll?.status === "open";
  await prisma.$transaction([
    prisma.decisionReaction.create({ data: { decisionId, userId, kind: "VETO", text: reason } }),
    prisma.decisionReaction.updateMany({ where: { decisionId, kind: { in: ["OBJECTION", "QUESTION"] }, answeredAt: null }, data: { answeredAt: now } }),
    ...(closesVote && d.poll ? [prisma.poll.update({ where: { id: d.poll.id }, data: { status: "closed", closedAt: now } })] : []),
  ]);
  // Cards waiting on this vote now have an answer to read (#845).
  if (closesVote && d.poll) await announcePollClosed(d.poll.id);

  const [members, agents, founder] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId: d.project.id, role: { not: "FOLLOWER" }, userId: { not: userId } }, select: { userId: true } }),
    agentUserIds(),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
  ]);
  const url = decisionHref(d.project.slug, { decisionId });
  const title = `${founder?.name ?? "Grundaren"} drev igenom ”${d.title}” med sitt veto`;
  for (const m of members) {
    if (agents.has(m.userId)) continue;
    await createNotification({ userId: m.userId, type: "decision_veto", title, body: reason.slice(0, 280), url });
  }
  return { ok: true };
}
