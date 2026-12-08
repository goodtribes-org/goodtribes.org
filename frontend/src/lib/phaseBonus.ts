import type { Prisma, ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { awardTokens } from "@/lib/tokens";
import { agentUserIds, STEWARD } from "@/lib/aiAgents";
import { createNotification } from "@/lib/notify";
import { PROJECT_PHASE_LABEL } from "@/lib/projectPhase";
import { logger } from "@/lib/logger";
import { bonusDueAt, bonusLines, bonusRate, isWorkPayout, settleAction, type BonusLine, type PhaseWork } from "@/lib/phaseBonusRules";

// Fasbonus (#535, epic #515). A CONTINUE at a phase gate starts a waiting
// bonus; a week later (or when the vote objections started closes) it is
// paid as TokenLedger rows through awardTokens, one per earner, each with
// its own idempotency key. No cron: settlePhaseBonuses runs when a member
// opens the workspace or the timeline, and when a gate vote closes.

// Idé and the old SPRINT step are one visible phase.
const samePhase = (phase: ProjectPhase): ProjectPhase[] => (phase === "IDEA" || phase === "SPRINT" ? ["IDEA", "SPRINT"] : [phase]);
const phaseLabel = (phase: ProjectPhase) => PROJECT_PHASE_LABEL[phase === "SPRINT" ? "IDEA" : phase] ?? phase;

/**
 * Called inside the gate decision's transaction when the outcome is
 * CONTINUE. Once per phase and project: a phase already paid (or waiting)
 * gets no second bonus if the project goes back and forward again. A
 * cancelled one doesn't block a later gate.
 */
export async function startPhaseBonus(
  tx: Prisma.TransactionClient,
  p: { projectId: string; gateDecisionId: string; phase: ProjectPhase; decidedAt: Date },
): Promise<void> {
  const earlier = await tx.phaseBonus.findFirst({
    where: { projectId: p.projectId, phase: { in: samePhase(p.phase) }, status: { in: ["PENDING", "PAID"] } },
    select: { id: true },
  });
  if (earlier) return;
  await tx.phaseBonus.create({
    data: { projectId: p.projectId, gateDecisionId: p.gateDecisionId, phase: p.phase, dueAt: bonusDueAt(p.decidedAt) },
  });
}

/**
 * What each earner got for work in the phase: done cards tagged with the
 * phase, work payouts only. The agents' work is paid to the stewardship
 * account (steg 14a), so a steward row on a card an agent did counts for
 * that agent — the bonus goes to the steward anyway, but the list can show
 * which agent did the work.
 */
export async function phaseWork(projectSlug: string, phase: ProjectPhase): Promise<PhaseWork[]> {
  // Only read here: the steward's id, to tell agent work from a person's.
  const [cards, steward] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { projectSlug, phase: { in: samePhase(phase) }, column: "DONE" },
      select: { assigneeId: true, tokenLedger: { select: { userId: true, tokens: true, reason: true } } },
    }),
    prisma.user.findUnique({ where: { email: STEWARD.email }, select: { id: true } }),
  ]);
  const agents = await agentUserIds();
  const work: PhaseWork[] = [];
  for (const c of cards) {
    for (const l of c.tokenLedger) {
      if (!isWorkPayout(l.reason)) continue;
      const byAgent = !!steward && l.userId === steward.id && c.assigneeId && agents.has(c.assigneeId);
      work.push({ earnerId: byAgent ? c.assigneeId! : l.userId, tokens: l.tokens });
    }
  }
  return work;
}

/** When the phase began: the CONTINUE that led into it, or the project's start. */
async function phaseStart(projectId: string, before: Date): Promise<Date> {
  const prev = await prisma.phaseGateDecision.findFirst({
    where: { projectId, outcome: "CONTINUE", createdAt: { lt: before } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (prev) return prev.createdAt;
  return (await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { createdAt: true } })).createdAt;
}

/**
 * Impact confirmed in the phase: a DELIVERED report the project submitted
 * during the phase that a site admin has verified (by the time the bonus
 * is settled — the review can take a few days). Grants and sponsorship
 * (SUPPORT_RECEIVED) are resources in, never impact.
 */
export async function impactConfirmedInPhase(projectId: string, decidedAt: Date): Promise<boolean> {
  const from = await phaseStart(projectId, decidedAt);
  const n = await prisma.impactReport.count({
    where: { projectId, kind: "DELIVERED", verifiedAt: { not: null }, createdAt: { gte: from, lte: decidedAt } },
  });
  return n > 0;
}

type BonusRow = { id: string; projectId: string; phase: ProjectPhase; dueAt: Date; gateDecision: { createdAt: Date; decidedById: string; poll: { status: "open" | "closed"; votes: { weight: number; optionOrder: number }[] } | null } };

async function loadPending(where: Prisma.PhaseBonusWhereInput): Promise<BonusRow[]> {
  const rows = await prisma.phaseBonus.findMany({
    where: { ...where, status: "PENDING" },
    select: {
      id: true,
      projectId: true,
      phase: true,
      dueAt: true,
      gateDecision: {
        select: {
          createdAt: true,
          decidedById: true,
          poll: { select: { status: true, votes: { select: { tokenWeight: true, pollOption: { select: { sortOrder: true } } } } } },
        },
      },
    },
  });
  return rows.map((r) => ({
    ...r,
    gateDecision: {
      createdAt: r.gateDecision.createdAt,
      decidedById: r.gateDecision.decidedById,
      poll: r.gateDecision.poll
        ? { status: r.gateDecision.poll.status, votes: r.gateDecision.poll.votes.map((v) => ({ weight: v.tokenWeight, optionOrder: v.pollOption.sortOrder })) }
        : null,
    },
  }));
}

/** Pay or cancel a project's waiting bonuses that are due. Safe to call often. */
export async function settlePhaseBonuses(projectId: string, now = new Date()): Promise<void> {
  for (const b of await loadPending({ projectId })) {
    try {
      await settleOne(b, now);
    } catch (err) {
      logger.error("phase bonus settle failed", { bonusId: b.id, err: String(err) });
    }
  }
}

/**
 * The cron sweep (process-outbox, every 5 minutes): settle every bonus whose
 * week has passed, also in projects nobody opens. Paying is idempotent (the
 * ledger key and the PENDING → PAID claim), so overlapping with a page view
 * or the next tick is harmless.
 */
export async function settleDuePhaseBonuses(now = new Date(), limit = 50): Promise<{ settled: number; failed: number }> {
  const due = (await loadPending({ dueAt: { lte: now } })).slice(0, limit);
  let failed = 0;
  for (const b of due) {
    try {
      await settleOne(b, now);
    } catch (err) {
      failed++;
      logger.error("phase bonus settle failed", { bonusId: b.id, err: String(err) });
    }
  }
  return { settled: due.length - failed, failed };
}

/** A gate vote closed: settle the bonus it was about. */
export async function settleBonusForPoll(pollId: string): Promise<void> {
  for (const b of await loadPending({ gateDecision: { pollId } })) {
    try {
      await settleOne(b, new Date());
    } catch (err) {
      logger.error("phase bonus settle failed", { bonusId: b.id, err: String(err) });
    }
  }
}

async function settleOne(b: BonusRow, now: Date) {
  const action = settleAction({ dueAt: b.dueAt, now, poll: b.gateDecision.poll });
  if (action === "wait") return;
  const project = await prisma.project.findUniqueOrThrow({ where: { id: b.projectId }, select: { slug: true, title: true } });
  const label = phaseLabel(b.phase);
  const href = `/projects/${project.slug}/tidslinje`;

  if (action === "cancel") {
    const done = await prisma.phaseBonus.updateMany({ where: { id: b.id, status: "PENDING" }, data: { status: "CANCELLED", settledAt: now } });
    if (done.count) {
      await createNotification({ userId: b.gateDecision.decidedById, type: "phase_bonus_cancelled", title: `Ingen fasbonus för ${label} i ${project.title}`, body: "Omröstningen sa att fasen inte var klar.", url: href });
    }
    return;
  }

  const rate = bonusRate(await impactConfirmedInPhase(b.projectId, b.gateDecision.createdAt));
  const lines = bonusLines(await phaseWork(project.slug, b.phase), rate);
  const total = lines.reduce((n, l) => n + l.bonus, 0);
  const paid = await prisma.$transaction(async (tx) => {
    // Claimed atomically, so two visits at once can't both pay.
    const claim = await tx.phaseBonus.updateMany({ where: { id: b.id, status: "PENDING" }, data: { status: "PAID", settledAt: now, ratePercent: rate, totalTokens: total } });
    if (!claim.count) return false;
    for (const l of lines) {
      await awardTokens(tx, {
        userId: l.earnerId,
        projectSlug: project.slug,
        tokens: l.bonus,
        reason: `Fasbonus ${label}: ${rate} % av ${l.earned}`,
        idempotencyKey: `phase-bonus:${b.id}:${l.earnerId}`,
      });
    }
    return true;
  });
  if (!paid) return;
  const agents = await agentUserIds();
  for (const l of lines.filter((x) => !agents.has(x.earnerId))) {
    await createNotification({ userId: l.earnerId, type: "phase_bonus_paid", title: `Ni klarade ${label} i ${project.title}`, body: `Du fick ${l.bonus} Tribe Tokens i fasbonus.`, url: href });
  }
}

export type PhaseBonusView = {
  status: "PENDING" | "PAID" | "CANCELLED";
  dueAt: string;
  ratePercent: number;
  voteOpen: boolean;
  lines: (BonusLine & { name: string | null; agent: boolean })[];
};

/**
 * The bonus at a gate, for the timeline. While it waits, the lines are what
 * it would be if paid now; once paid, what the ledger got.
 */
export async function getPhaseBonusView(gateDecisionId: string): Promise<PhaseBonusView | null> {
  const b = await prisma.phaseBonus.findUnique({
    where: { gateDecisionId },
    select: { id: true, projectId: true, phase: true, status: true, dueAt: true, ratePercent: true, project: { select: { slug: true } }, gateDecision: { select: { createdAt: true, poll: { select: { status: true } } } } },
  });
  if (!b) return null;
  const rate = b.ratePercent ?? bonusRate(await impactConfirmedInPhase(b.projectId, b.gateDecision.createdAt));
  const lines = b.status === "CANCELLED" ? [] : b.status === "PAID" ? await paidLines(b.id) : bonusLines(await phaseWork(b.project.slug, b.phase), rate);
  const [agents, users] = await Promise.all([
    agentUserIds(),
    prisma.user.findMany({ where: { id: { in: lines.map((l) => l.earnerId) } }, select: { id: true, name: true } }),
  ]);
  const names = new Map(users.map((u) => [u.id, u.name]));
  return {
    status: b.status,
    dueAt: b.dueAt.toISOString().slice(0, 10),
    ratePercent: rate,
    voteOpen: b.gateDecision.poll?.status === "open",
    // People first, the agents (whose part goes to the steward) after.
    lines: lines
      .map((l) => ({ ...l, name: names.get(l.earnerId) ?? null, agent: agents.has(l.earnerId) }))
      .sort((a, c) => Number(a.agent) - Number(c.agent) || c.earned - a.earned),
  };
}

// What was actually paid: the ledger rows, keyed per earner (the key keeps
// the agent's id even though the steward holds the tokens).
async function paidLines(bonusId: string): Promise<BonusLine[]> {
  const prefix = `phase-bonus:${bonusId}:`;
  const rows = await prisma.tokenLedger.findMany({ where: { idempotencyKey: { startsWith: prefix } }, select: { idempotencyKey: true, tokens: true, reason: true } });
  return rows.map((r) => ({
    earnerId: r.idempotencyKey!.slice(prefix.length),
    bonus: r.tokens,
    earned: Number(/av (\d+)$/.exec(r.reason)?.[1] ?? 0),
  }));
}

/** Whether objections to this gate decision can still start a vote. */
export async function bonusWaitsOn(gateDecisionId: string): Promise<boolean> {
  const b = await prisma.phaseBonus.findUnique({ where: { gateDecisionId }, select: { status: true } });
  return b?.status === "PENDING";
}
