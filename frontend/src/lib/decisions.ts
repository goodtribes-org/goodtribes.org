import type { DecisionReactionKind, ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { workReader } from "@/lib/openWork";
import { swedishDay } from "@/lib/timelineRules";
import { votingHolders } from "@/lib/tokens";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { PROJECT_PHASE_LABEL } from "@/lib/projectPhase";
import { bonusWaitsOn, getPhaseBonusView, type PhaseBonusView } from "@/lib/phaseBonus";
import { checkVeto, vetoHolds, type FounderVetoMode } from "@/lib/founderVetoRules";

const OUTCOME_LABEL: Record<string, string> = { CONTINUE: "Gå vidare", ADJUST: "Justera", PIVOT: "Pivotera", PAUSE: "Pausa" };
export const gateTitle = (fromPhase: string, outcome: string) => `Fasgrind ${PROJECT_PHASE_LABEL[fromPhase] ?? fromPhase}: ${OUTCOME_LABEL[outcome] ?? outcome}`;

// Beslut i tidslinjen (#380). A decision holds from the moment it's taken;
// the others react afterwards (support, question, objection) and the one who
// decided answers or changes it. If objections reach a third of the
// project's Tribe Tokens it becomes a real vote (an ordinary Poll). Gate
// decisions (PhaseGateDecision) get the same reactions. Decisions never pay
// or move tokens — the token sums here only weigh objections.

export type DecisionTarget = { decisionId: string } | { gateDecisionId: string };

export type ObjectionStatus = { objectionTokens: number; total: number; threshold: number; reached: boolean };

/** Pure: how much of the project's tokens object, and whether that's a third. */
export function objectionStatus(objectorIds: string[], holdings: Map<string, number>): ObjectionStatus {
  const total = [...holdings.values()].reduce((n, v) => n + Math.max(0, v), 0);
  const objectionTokens = [...new Set(objectorIds)].reduce((n, id) => n + Math.max(0, holdings.get(id) ?? 0), 0);
  const threshold = Math.ceil(total / 3);
  // With no tokens in the project there's nothing to weigh, so no vote.
  return { objectionTokens, total, threshold, reached: total > 0 && objectionTokens >= threshold };
}

// The agents' and the stewardship account's tokens don't count (steg 14).
export async function tokenHoldings(projectSlug: string): Promise<Map<string, number>> {
  const rows = await votingHolders(projectSlug);
  return new Map(rows.map((r) => [r.userId, r.balance]));
}

// What a reaction belongs to: the project and who decided.
type Owner = { projectId: string; projectSlug: string; projectTitle: string; decidedById: string; title: string; gate: boolean };

async function ownerOf(target: DecisionTarget): Promise<Owner | null> {
  if ("decisionId" in target) {
    const d = await prisma.projectDecision.findUnique({ where: { id: target.decisionId }, select: { title: true, decidedById: true, project: { select: { id: true, slug: true, title: true } } } });
    return d ? { projectId: d.project.id, projectSlug: d.project.slug, projectTitle: d.project.title, decidedById: d.decidedById, title: d.title, gate: false } : null;
  }
  const g = await prisma.phaseGateDecision.findUnique({ where: { id: target.gateDecisionId }, select: { outcome: true, decidedById: true, fromPhase: true, project: { select: { id: true, slug: true, title: true } } } });
  return g ? { projectId: g.project.id, projectSlug: g.project.slug, projectTitle: g.project.title, decidedById: g.decidedById, title: gateTitle(g.fromPhase, g.outcome), gate: true } : null;
}

const where = (target: DecisionTarget) => ("decisionId" in target ? { decisionId: target.decisionId } : { gateDecisionId: target.gateDecisionId });
export const decisionHref = (slug: string, target: DecisionTarget) =>
  `/projects/${slug}/tidslinje?${"decisionId" in target ? `beslut=${target.decisionId}` : `grind=${target.gateDecisionId}`}`;

export type DecisionView = {
  target: DecisionTarget;
  gate: boolean;
  title: string;
  why: string | null;
  outcome: string | null;
  date: string;
  /** The moment itself: whether the talk about it is in the open. */
  madeAt: string;
  decidedBy: { id: string; name: string | null; image: string | null };
  reactions: { id: string; kind: DecisionReactionKind; text: string | null; answered: boolean; date: string; user: { id: string; name: string | null; image: string | null } }[];
  support: number;
  mySupport: boolean;
  openObjections: number;
  status: ObjectionStatus;
  cards: { id: string; title: string; column: string }[];
  /** "Vi har tänkt om" (#1100): the texts before and now are on its own page. */
  rethinkId: string | null;
  poll: { id: string; status: string } | null;
  /** Gate decisions only: the phase bonus it started (#535). */
  bonus: PhaseBonusView | null;
  canReact: boolean;
  canAnswer: boolean;
  /** Grundarens veto (#917), project decisions only: what the founder chose and whether it holds now. */
  founderVeto: { mode: FounderVetoMode; holds: boolean } | null;
  /** The founder pushed this decision through against the vote. */
  vetoed: boolean;
  /** The viewer is the founder and may push it through now (a reason is still needed). */
  canVeto: boolean;
};

const person = { select: { id: true, name: true, image: true } } as const;

export async function getDecisionView(target: DecisionTarget, userId: string | null): Promise<DecisionView | null> {
  const owner = await ownerOf(target);
  if (!owner) return null;
  // Why, by whom and what people answered: the team, and everyone else for a decision made in the open.
  const reader = await workReader(owner.projectId, userId);
  const [base, reactions, holdings, role, project] = await Promise.all([
    "decisionId" in target
      ? prisma.projectDecision.findUnique({
          where: { id: target.decisionId },
          select: { title: true, why: true, createdAt: true, decidedBy: person, cards: { select: { id: true, title: true, column: true }, orderBy: { createdAt: "asc" } }, poll: { select: { id: true, status: true } }, rethink: { select: { id: true } } },
        })
      : prisma.phaseGateDecision.findUnique({ where: { id: target.gateDecisionId }, select: { outcome: true, note: true, createdAt: true, decidedById: true, poll: { select: { id: true, status: true } } } }),
    prisma.decisionReaction.findMany({ where: where(target), orderBy: { createdAt: "asc" }, select: { id: true, kind: true, text: true, answeredAt: true, createdAt: true, user: person } }),
    tokenHoldings(owner.projectSlug),
    userId ? getProjectRole(owner.projectId, userId) : null,
    owner.gate ? null : prisma.project.findUnique({ where: { id: owner.projectId }, select: { ownerId: true, founderVeto: true } }),
  ]);
  if (!base || !reader.reads(base.createdAt)) return null;
  const totalTokens = [...holdings.values()].reduce((n, v) => n + Math.max(0, v), 0);
  const founderTokens = project ? (holdings.get(project.ownerId) ?? 0) : 0;
  const vetoed = reactions.some((r) => r.kind === "VETO");
  const hasVote = "poll" in base && !!base.poll;
  const member = !!role && role !== "FOLLOWER";
  const decidedBy =
    "decidedBy" in base ? base.decidedBy : ((await prisma.user.findUnique({ where: { id: owner.decidedById }, ...person })) ?? { id: owner.decidedById, name: null, image: null });
  const objectors = reactions.filter((r) => r.kind === "OBJECTION").map((r) => r.user.id);
  return {
    target,
    gate: owner.gate,
    title: "title" in base ? base.title : owner.title,
    why: "why" in base ? base.why : base.note,
    outcome: "outcome" in base ? base.outcome : null,
    date: swedishDay(base.createdAt),
    madeAt: base.createdAt.toISOString(),
    decidedBy,
    reactions: reactions
      .filter((r) => r.kind !== "SUPPORT")
      .map((r) => ({ id: r.id, kind: r.kind, text: r.text, answered: !!r.answeredAt, date: swedishDay(r.createdAt), user: r.user })),
    support: reactions.filter((r) => r.kind === "SUPPORT").length,
    mySupport: !!userId && reactions.some((r) => r.kind === "SUPPORT" && r.user.id === userId),
    openObjections: reactions.filter((r) => (r.kind === "OBJECTION" || r.kind === "QUESTION") && !r.answeredAt).length,
    status: objectionStatus(objectors, holdings),
    cards: "cards" in base ? base.cards : [],
    rethinkId: "rethink" in base ? (base.rethink?.id ?? null) : null,
    poll: "poll" in base && base.poll ? { id: base.poll.id, status: base.poll.status } : null,
    bonus: reader.inside && "gateDecisionId" in target ? await getPhaseBonusView(target.gateDecisionId) : null,
    canReact: member,
    canAnswer: !!userId && (userId === owner.decidedById || isLeadRole(role)),
    founderVeto: project ? { mode: project.founderVeto, holds: vetoHolds(project.founderVeto, founderTokens, totalTokens) } : null,
    vetoed,
    canVeto:
      !!project &&
      checkVeto({ isFounder: userId === project.ownerId, mode: project.founderVeto, founderTokens, totalTokens, hasVote, alreadyVetoed: vetoed, reason: "x" }).ok,
  };
}

export type DecisionResult = { ok: true } | { ok: false; reason: "not_found" | "not_member" | "not_allowed" | "invalid" };

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

export async function createDecision(
  userId: string,
  projectSlug: string,
  input: { title: string; why?: string; phase?: ProjectPhase | null; stepKey?: string | null },
): Promise<DecisionResult & { id?: string }> {
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { ok: false, reason: "not_found" };
  const role = await getProjectRole(project.id, userId);
  if (!role || role === "FOLLOWER") return { ok: false, reason: "not_member" };
  const title = clean(input.title, 200);
  if (!title) return { ok: false, reason: "invalid" };
  const d = await prisma.projectDecision.create({
    data: { projectId: project.id, title, why: clean(input.why, 2000) || null, phase: input.phase ?? null, stepKey: clean(input.stepKey, 80) || null, decidedById: userId },
  });
  return { ok: true, id: d.id };
}

export async function toggleSupport(userId: string, target: DecisionTarget): Promise<DecisionResult> {
  const owner = await ownerOf(target);
  if (!owner) return { ok: false, reason: "not_found" };
  const role = await getProjectRole(owner.projectId, userId);
  if (!role || role === "FOLLOWER") return { ok: false, reason: "not_member" };
  const existing = await prisma.decisionReaction.findFirst({ where: { ...where(target), userId, kind: "SUPPORT" }, select: { id: true } });
  if (existing) await prisma.decisionReaction.delete({ where: { id: existing.id } });
  else await prisma.decisionReaction.create({ data: { ...where(target), userId, kind: "SUPPORT" } });
  return { ok: true };
}

/** A comment, question or objection. An objection may start a vote. */
export async function addReaction(userId: string, target: DecisionTarget, kind: "COMMENT" | "QUESTION" | "OBJECTION", text: string): Promise<DecisionResult> {
  const owner = await ownerOf(target);
  if (!owner) return { ok: false, reason: "not_found" };
  const role = await getProjectRole(owner.projectId, userId);
  if (!role || role === "FOLLOWER") return { ok: false, reason: "not_member" };
  const body = clean(text, 2000);
  if (!body) return { ok: false, reason: "invalid" };
  await prisma.decisionReaction.create({ data: { ...where(target), userId, kind, text: body } });

  const href = decisionHref(owner.projectSlug, target);
  if (kind !== "COMMENT" && userId !== owner.decidedById) {
    const who = (await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? "Någon";
    await createNotification({
      userId: owner.decidedById,
      type: kind === "OBJECTION" ? "decision_objection" : "decision_question",
      title: kind === "OBJECTION" ? `${who} har en invändning mot ”${owner.title}”` : `${who} har en fråga om ”${owner.title}”`,
      body: body.slice(0, 200),
      url: href,
    });
  }
  if (kind === "OBJECTION") {
    if ("decisionId" in target) await startVoteIfReached(target.decisionId, userId);
    else await startGateVoteIfReached(target.gateDecisionId, userId);
  }
  return { ok: true };
}

// A third of the project's tokens object: the decision goes to a vote.
async function startVoteIfReached(decisionId: string, triggeredBy: string) {
  const d = await prisma.projectDecision.findUnique({ where: { id: decisionId }, select: { title: true, why: true, pollId: true, decidedById: true, project: { select: { slug: true } } } });
  if (!d || d.pollId) return;
  const [objections, holdings] = await Promise.all([
    prisma.decisionReaction.findMany({ where: { decisionId, kind: "OBJECTION" }, select: { userId: true } }),
    tokenHoldings(d.project.slug),
  ]);
  const status = objectionStatus(objections.map((o) => o.userId), holdings);
  if (!status.reached) return;
  const poll = await prisma.poll.create({
    data: {
      projectSlug: d.project.slug,
      createdById: triggeredBy,
      title: `Ska beslutet stå kvar? ${d.title}`.slice(0, 200),
      description: `Invändningar från ${status.objectionTokens} av ${status.total} tokens startade en röstning.${d.why ? `\n\nVarför beslutet togs: ${d.why}` : ""}`,
      type: "yes_no",
      isBinding: true,
      options: { create: [{ label: "Ja, det står kvar", sortOrder: 0 }, { label: "Nej, ändra det", sortOrder: 1 }] },
    },
  });
  // Only the first one to get there links its poll (pollId is unique).
  const linked = await prisma.projectDecision.updateMany({ where: { id: decisionId, pollId: null }, data: { pollId: poll.id } });
  if (!linked.count) {
    await prisma.poll.delete({ where: { id: poll.id } });
    return;
  }
  const notify = new Set([d.decidedById, ...objections.map((o) => o.userId)]);
  for (const uid of notify) {
    await createNotification({ userId: uid, type: "decision_vote", title: `”${d.title}” går till röstning`, url: `/projects/${d.project.slug}/polls/${poll.id}` });
  }
}

// A gate decision goes to a vote only while its phase bonus waits (#535):
// the question is whether the phase was really done, and a "no" means no
// bonus. The decision itself stands either way, as at every gate.
async function startGateVoteIfReached(gateDecisionId: string, triggeredBy: string) {
  if (!(await bonusWaitsOn(gateDecisionId))) return;
  const g = await prisma.phaseGateDecision.findUnique({ where: { id: gateDecisionId }, select: { fromPhase: true, outcome: true, note: true, pollId: true, decidedById: true, project: { select: { slug: true } } } });
  if (!g || g.pollId) return;
  const [objections, holdings] = await Promise.all([
    prisma.decisionReaction.findMany({ where: { gateDecisionId, kind: "OBJECTION" }, select: { userId: true } }),
    tokenHoldings(g.project.slug),
  ]);
  const status = objectionStatus(objections.map((o) => o.userId), holdings);
  if (!status.reached) return;
  const phase = PROJECT_PHASE_LABEL[g.fromPhase === "SPRINT" ? "IDEA" : g.fromPhase] ?? g.fromPhase;
  const poll = await prisma.poll.create({
    data: {
      projectSlug: g.project.slug,
      createdById: triggeredBy,
      title: `Var ${phase}-fasen klar?`.slice(0, 200),
      description: `Invändningar från ${status.objectionTokens} av ${status.total} tokens startade en röstning om grindbeslutet. Säger röstningen nej betalas ingen fasbonus.${g.note ? `\n\nMotivering: ${g.note}` : ""}`,
      type: "yes_no",
      isBinding: true,
      options: { create: [{ label: "Ja, fasen var klar", sortOrder: 0 }, { label: "Nej, den var inte klar", sortOrder: 1 }] },
    },
  });
  const linked = await prisma.phaseGateDecision.updateMany({ where: { id: gateDecisionId, pollId: null }, data: { pollId: poll.id } });
  if (!linked.count) {
    await prisma.poll.delete({ where: { id: poll.id } });
    return;
  }
  for (const uid of new Set([g.decidedById, ...objections.map((o) => o.userId)])) {
    await createNotification({ userId: uid, type: "decision_vote", title: `Var ${phase}-fasen klar? Grindbeslutet går till röstning`, url: `/projects/${g.project.slug}/polls/${poll.id}` });
  }
}

async function answeredNotify(owner: Owner, target: DecisionTarget, by: string, title: string) {
  const open = await prisma.decisionReaction.findMany({ where: { ...where(target), kind: { in: ["OBJECTION", "QUESTION"] }, answeredAt: null }, select: { id: true, userId: true } });
  if (open.length) await prisma.decisionReaction.updateMany({ where: { id: { in: open.map((o) => o.id) } }, data: { answeredAt: new Date() } });
  for (const uid of new Set(open.map((o) => o.userId).filter((u) => u !== by))) {
    await createNotification({ userId: uid, type: "decision_answered", title, url: decisionHref(owner.projectSlug, target) });
  }
}

/** The decider (or a lead) answers; open questions and objections close. */
export async function answerDecision(userId: string, target: DecisionTarget, text: string): Promise<DecisionResult> {
  const owner = await ownerOf(target);
  if (!owner) return { ok: false, reason: "not_found" };
  const role = await getProjectRole(owner.projectId, userId);
  if (userId !== owner.decidedById && !isLeadRole(role)) return { ok: false, reason: "not_allowed" };
  const body = clean(text, 2000);
  if (!body) return { ok: false, reason: "invalid" };
  await prisma.decisionReaction.create({ data: { ...where(target), userId, kind: "ANSWER", text: body } });
  await answeredNotify(owner, target, userId, `Svar om ”${owner.title}”`);
  return { ok: true };
}

/** The decider (or a lead) changes the decision; what it said is kept. */
export async function changeDecision(userId: string, decisionId: string, input: { title: string; why?: string }): Promise<DecisionResult> {
  const target = { decisionId };
  const owner = await ownerOf(target);
  if (!owner) return { ok: false, reason: "not_found" };
  const role = await getProjectRole(owner.projectId, userId);
  if (userId !== owner.decidedById && !isLeadRole(role)) return { ok: false, reason: "not_allowed" };
  const title = clean(input.title, 200);
  if (!title) return { ok: false, reason: "invalid" };
  await prisma.$transaction([
    prisma.projectDecision.update({ where: { id: decisionId }, data: { title, why: clean(input.why, 2000) || null } }),
    prisma.decisionReaction.create({ data: { decisionId, userId, kind: "CHANGE", text: owner.title } }),
  ]);
  await answeredNotify(owner, target, userId, `”${owner.title}” ändrades till ”${title}”`);
  return { ok: true };
}

/** Open objections and questions waiting for this person's answer (for the coach). */
export async function objectionsWaitingFor(userId: string): Promise<{ id: string; who: string | null; decision: string; project: string; href: string }[]> {
  const rows = await prisma.decisionReaction.findMany({
    where: {
      kind: "OBJECTION",
      answeredAt: null,
      userId: { not: userId },
      OR: [{ decision: { decidedById: userId } }, { gateDecision: { decidedById: userId } }],
    },
    orderBy: { createdAt: "asc" },
    take: 5,
    select: {
      id: true,
      decisionId: true,
      gateDecisionId: true,
      user: { select: { name: true } },
      decision: { select: { title: true, project: { select: { slug: true, title: true } } } },
      gateDecision: { select: { fromPhase: true, outcome: true, project: { select: { slug: true, title: true } } } },
    },
  });
  return rows.flatMap((r) => {
    const p = r.decision?.project ?? r.gateDecision?.project;
    if (!p) return [];
    const target: DecisionTarget = r.decisionId ? { decisionId: r.decisionId } : { gateDecisionId: r.gateDecisionId! };
    return [{ id: r.id, who: r.user.name, decision: r.decision?.title ?? gateTitle(r.gateDecision!.fromPhase, r.gateDecision!.outcome), project: p.title, href: decisionHref(p.slug, target) }];
  });
}
