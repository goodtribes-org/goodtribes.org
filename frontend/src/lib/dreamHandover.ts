import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { hasProjectRole } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { agentUserIds } from "@/lib/aiAgents";
import { applyOwnershipTransfer } from "@/lib/ownershipTransfer";
import {
  ANSWER_DAYS,
  answerDeadline,
  checkFounderAsk,
  founderDeadline,
  handoverReason,
  isOpen,
  nextHandoverStep,
  type FounderAskCheck,
  type HandoverStep,
} from "@/lib/dreamHandoverRules";

// Who takes over a released dream (#667), the running part. The rules are in
// lib/dreamHandoverRules.ts. No cron of its own: advanceDreamHandover runs in
// the outbox sweep (/api/cron/process-outbox), when someone asks to take it
// over or answers a question, and when the project page is viewed.

type ReleasedProject = { id: string; slug: string; title: string; ownerId: string; initiatorId: string | null; abandonedAt: Date | null; removedAt: Date | null };

const projectSelect = { id: true, slug: true, title: true, ownerId: true, initiatorId: true, abandonedAt: true, removedAt: true } as const;

// The project's Tribe Token holders with a voice (as votingHolders: no agents,
// no stewardship account), not deleted accounts, with when they first got tokens.
async function tokenHolders(slug: string) {
  const [rows, agents] = await Promise.all([
    prisma.tokenLedger.groupBy({ by: ["userId"], where: { projectSlug: slug }, _sum: { tokens: true }, _min: { createdAt: true } }),
    agentUserIds(),
  ]);
  const positive = rows.filter((r) => (r._sum.tokens ?? 0) > 0 && !agents.has(r.userId));
  const deleted = positive.length
    ? new Set((await prisma.user.findMany({ where: { id: { in: positive.map((r) => r.userId) }, deletedAt: { not: null } }, select: { id: true } })).map((u) => u.id))
    : new Set<string>();
  return positive
    .filter((r) => !deleted.has(r.userId))
    .map((r) => ({ userId: r.userId, tokens: r._sum.tokens ?? 0, firstAt: r._min.createdAt ?? new Date(0) }));
}

// This release's questions. Older ones (from an earlier release) are left
// out, and an open one of those is closed so it can't block a new question.
async function releaseAsks(project: ReleasedProject & { abandonedAt: Date }, now: Date) {
  await prisma.dreamHandoverAsk.updateMany({
    where: { projectId: project.id, status: "OPEN", OR: [{ createdAt: { lt: project.abandonedAt } }, { expiresAt: { lte: now } }] },
    data: { status: "EXPIRED" },
  });
  return prisma.dreamHandoverAsk.findMany({
    where: { projectId: project.id, createdAt: { gte: project.abandonedAt } },
    orderBy: { createdAt: "asc" },
  });
}

async function computeStep(project: ReleasedProject & { abandonedAt: Date }, now: Date): Promise<HandoverStep> {
  const [asks, holders, interests] = await Promise.all([
    releaseAsks(project, now),
    tokenHolders(project.slug),
    prisma.projectOwnershipInterest.findMany({ where: { projectId: project.id }, select: { userId: true, createdAt: true } }),
  ]);
  return nextHandoverStep({ releasedAt: project.abandonedAt, now, ownerId: project.ownerId, asks, holders, interests });
}

async function createAsk(project: ReleasedProject, userId: string, askedBy: "FOUNDER" | "TOKENS", askedById: string | null, now: Date): Promise<boolean> {
  try {
    await prisma.dreamHandoverAsk.create({ data: { projectId: project.id, userId, askedBy, askedById, expiresAt: answerDeadline(now) } });
  } catch (err) {
    // Another run asked someone at the same moment (one open per project).
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false;
    throw err;
  }
  await createNotification({
    userId,
    type: "dream_handover_ask",
    title: askedBy === "FOUNDER" ? `Vill du driva ${project.title} vidare?` : `Vill du ta över ${project.title}?`,
    body:
      askedBy === "FOUNDER"
        ? `Skaparen frågar dig. Svara inom ${ANSWER_DAYS} dagar.`
        : `Skaparen har släppt den, och du har flest tokens av dem som inte fått frågan än. Svara inom ${ANSWER_DAYS} dagar.`,
    url: `/projects/${project.slug}`,
  });
  return true;
}

/** One step for one project: ask the next one, or give it to the first who asked. */
export async function advanceDreamHandover(projectId: string, now = new Date()): Promise<HandoverStep | null> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: projectSelect });
  if (!project?.abandonedAt || project.removedAt) return null;
  const released = { ...project, abandonedAt: project.abandonedAt };
  const step = await computeStep(released, now);
  if (step.kind === "ask") {
    await createAsk(project, step.userId, "TOKENS", null, now);
  } else if (step.kind === "give") {
    await applyOwnershipTransfer({ project, toUserId: step.userId, actorId: null, reason: handoverReason("first_interest"), byAdmin: false });
  }
  return step;
}

/** The outbox sweep: every project looking for an owner. */
export async function advanceDreamHandovers(now = new Date()): Promise<{ asked: number; given: number; failed: number }> {
  const projects = await prisma.project.findMany({ where: { abandonedAt: { not: null }, removedAt: null }, select: { id: true }, take: 500 });
  const out = { asked: 0, given: 0, failed: 0 };
  for (const p of projects) {
    try {
      const step = await advanceDreamHandover(p.id, now);
      if (step?.kind === "ask") out.asked++;
      if (step?.kind === "give") out.given++;
    } catch (err) {
      out.failed++;
      logger.error("dream handover: step failed", { projectId: p.id, err: String(err) });
    }
  }
  return out;
}

// Who the founder may ask: a real member (not a follower, not an agent, not
// a deleted account) or someone who asked to take it over.
async function eligibleTargets(project: ReleasedProject): Promise<{ userId: string; name: string | null; interested: boolean }[]> {
  const [members, interests, agents] = await Promise.all([
    prisma.projectMember.findMany({
      where: { projectId: project.id, role: { not: "FOLLOWER" }, userId: { not: project.ownerId }, user: { deletedAt: null } },
      select: { userId: true, user: { select: { name: true } } },
    }),
    prisma.projectOwnershipInterest.findMany({
      where: { projectId: project.id, userId: { not: project.ownerId } },
      select: { userId: true, user: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    agentUserIds(),
  ]);
  const out = new Map<string, { userId: string; name: string | null; interested: boolean }>();
  for (const m of members) if (!agents.has(m.userId)) out.set(m.userId, { userId: m.userId, name: m.user.name, interested: false });
  for (const i of interests) out.set(i.userId, { userId: i.userId, name: i.user.name, interested: true });
  return [...out.values()];
}

/** The founder asks someone to drive the dream on. A question already open is cancelled (that person stays in the queue). */
export async function founderAsk(slug: string, founderId: string, userId: string, now = new Date()): Promise<FounderAskCheck> {
  const project = await prisma.project.findUnique({ where: { slug }, select: projectSelect });
  if (!project) return { ok: false, error: "not_founder" };
  const [isFounder, targets] = await Promise.all([hasProjectRole(project.id, founderId, ["FOUNDER"]), eligibleTargets(project)]);
  const check = checkFounderAsk({
    isFounder,
    released: !!project.abandonedAt && !project.removedAt,
    targetIsOwner: userId === project.ownerId,
    targetEligible: targets.some((t) => t.userId === userId),
  });
  if (!check.ok) return check;
  await prisma.dreamHandoverAsk.updateMany({ where: { projectId: project.id, status: "OPEN" }, data: { status: "CANCELLED", answeredAt: now } });
  await createAsk(project, userId, "FOUNDER", founderId, now);
  return check;
}

export type AnswerResult = { ok: true; accepted: boolean } | { ok: false; error: "no_question" };

/** The person asked answers. Yes: they become owner. No: the next one is asked. */
export async function answerHandoverAsk(slug: string, userId: string, accept: boolean, now = new Date()): Promise<AnswerResult> {
  const project = await prisma.project.findUnique({ where: { slug }, select: projectSelect });
  if (!project?.abandonedAt || project.removedAt) return { ok: false, error: "no_question" };
  const ask = await prisma.dreamHandoverAsk.findFirst({ where: { projectId: project.id, userId, status: "OPEN", createdAt: { gte: project.abandonedAt } } });
  if (!ask || !isOpen(ask, now)) return { ok: false, error: "no_question" };

  // Claim the question, so a double click answers once.
  const claimed = await prisma.dreamHandoverAsk.updateMany({
    where: { id: ask.id, status: "OPEN" },
    data: { status: accept ? "ACCEPTED" : "DECLINED", answeredAt: now },
  });
  if (claimed.count === 0) return { ok: false, error: "no_question" };

  if (accept) {
    await applyOwnershipTransfer({
      project,
      toUserId: userId,
      actorId: userId,
      reason: handoverReason(ask.askedBy === "FOUNDER" ? "accepted_founder" : "accepted_tokens"),
      byAdmin: false,
    });
    return { ok: true, accepted: true };
  }

  // A no also withdraws any interest, so the dream doesn't come back to them as the first who asked.
  await prisma.projectOwnershipInterest.deleteMany({ where: { projectId: project.id, userId } });
  if (ask.askedBy === "FOUNDER") {
    const name = (await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name;
    await createNotification({
      userId: project.ownerId,
      type: "dream_handover_declined",
      title: `${name ?? "Den du frågade"} tackade nej till ${project.title}`,
      url: `/projects/${project.slug}/ide#fasgrind`,
    });
  }
  await advanceDreamHandover(project.id, now);
  return { ok: true, accepted: false };
}

export type HandoverStatus = {
  /** The open question, if any. */
  open: { userId: string; name: string | null; askedBy: "FOUNDER" | "TOKENS"; until: Date } | null;
  /** While the founder has the first word: when the platform starts asking. */
  founderUntil: Date | null;
  /** Nobody left to ask and nobody has asked to take it over. */
  waitingForInterest: boolean;
  /** Who the founder may ask. */
  targets: { userId: string; name: string | null; interested: boolean }[];
};

/** For the founder's box, the banner and site admin's panel. Reads only. */
export async function getHandoverStatus(projectId: string, now = new Date()): Promise<HandoverStatus | null> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: projectSelect });
  if (!project?.abandonedAt || project.removedAt) return null;
  const released = { ...project, abandonedAt: project.abandonedAt };
  const [asks, holders, interests, targets] = await Promise.all([
    prisma.dreamHandoverAsk.findMany({ where: { projectId, createdAt: { gte: project.abandonedAt } } }),
    tokenHolders(project.slug),
    prisma.projectOwnershipInterest.findMany({ where: { projectId }, select: { userId: true, createdAt: true } }),
    eligibleTargets(project),
  ]);
  const open = asks.find((a) => isOpen(a, now));
  const step = nextHandoverStep({ releasedAt: released.abandonedAt, now, ownerId: project.ownerId, asks, holders, interests });
  const openName = open ? (await prisma.user.findUnique({ where: { id: open.userId }, select: { name: true } }))?.name ?? null : null;
  return {
    open: open ? { userId: open.userId, name: openName, askedBy: open.askedBy, until: open.expiresAt } : null,
    founderUntil: step.kind === "wait" && step.reason === "founder" ? founderDeadline(released.abandonedAt) : null,
    waitingForInterest: step.kind === "wait" && step.reason === "no_interest",
    targets,
  };
}

/** The viewer's own open question on this project, if any. */
export async function myHandoverAsk(projectId: string, userId: string, now = new Date()): Promise<{ until: Date; askedBy: "FOUNDER" | "TOKENS" } | null> {
  const ask = await prisma.dreamHandoverAsk.findFirst({ where: { projectId, userId, status: "OPEN", expiresAt: { gt: now } }, select: { expiresAt: true, askedBy: true, createdAt: true, project: { select: { abandonedAt: true } } } });
  if (!ask?.project.abandonedAt || ask.createdAt < ask.project.abandonedAt) return null;
  return { until: ask.expiresAt, askedBy: ask.askedBy };
}

/** A release ended (taken back or passed on): its questions go. */
export async function clearHandoverAsks(projectId: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  await db.dreamHandoverAsk.deleteMany({ where: { projectId } });
}
