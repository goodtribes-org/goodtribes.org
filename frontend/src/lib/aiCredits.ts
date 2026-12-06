import type { AiCreditRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

// AI-krediter (#370, decided by Niklas 2026-11-28). A project's AI money:
// a one-off pot for the Idé phase ($2), and after that what a site admin
// grants on an application (at most $5 a month per project). Paying in is
// planned but waits for Stripe in production (ops#9).
//
// The ledger (AiCreditEntry) is append-only and the balance is its sum.
// Amounts are stored in micro-dollars — exactly what lib/aiCost.ts charges a
// call — and shown as credits, 100 credits = $1. On Vertex the dollars are
// relative weights, not the invoice, which is why the UI never shows them.
//
// Every project shares the site's cap as well (lib/anthropic.ts,
// isAiSitePaused): a project's own credits never get past it.

export const MICRO_USD_PER_CREDIT = 10_000;

function usdEnv(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** The Idé phase's pot, in credits (default $2 = 200). */
export function ideaPotCredits(): number {
  return Math.round(usdEnv("AI_IDEA_POT_USD", 2) * 100);
}

/** The most a project can be granted in a calendar month, in credits (default $5 = 500). */
export function monthlyGrantCapCredits(): number {
  return Math.round(usdEnv("AI_CREDIT_MONTHLY_GRANT_CAP_USD", 5) * 100);
}

export const creditsFromMicro = (micro: number) => Math.floor(micro / MICRO_USD_PER_CREDIT);

function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// The pot is created the first time it's needed, so projects that existed
// before #370 get it too (decided: a full pot for everyone). The unique
// grantKey makes two concurrent first calls create it once.
async function ensureIdeaPot(projectId: string): Promise<void> {
  await prisma.aiCreditEntry.createMany({
    data: [{ projectId, kind: "PHASE_GRANT", amountMicroUsd: ideaPotCredits() * MICRO_USD_PER_CREDIT, grantKey: `idea-pot:${projectId}` }],
    skipDuplicates: true,
  });
}

async function balanceMicro(projectId: string): Promise<number> {
  await ensureIdeaPot(projectId);
  const agg = await prisma.aiCreditEntry.aggregate({ where: { projectId }, _sum: { amountMicroUsd: true } });
  return agg._sum.amountMicroUsd ?? 0;
}

/** The gate: is there anything left? A call started with credits left may finish and overshoot by one run. */
export async function hasAiCredits(projectId: string): Promise<boolean> {
  try {
    return (await balanceMicro(projectId)) > 0;
  } catch (err) {
    // Same fail-open rule as the rate limits: a database hiccup shouldn't
    // switch AI off; the site cap still holds.
    logger.error("ai credits: balance check failed", { projectId, err: String(err) });
    return true;
  }
}

/** Charges one AI call to the project. Called fire-and-forget from withSpendMetering. */
export async function recordAiCreditSpend(projectId: string, microUsd: number, feature: string, aiCallId?: string | null): Promise<void> {
  if (microUsd <= 0) return;
  try {
    await prisma.aiCreditEntry.create({ data: { projectId, kind: "SPEND", amountMicroUsd: -Math.ceil(microUsd), feature, aiCallId: aiCallId ?? null } });
  } catch (err) {
    logger.error("ai credits: could not record spend", { projectId, microUsd, err: String(err) });
  }
}

async function grantedThisMonthCredits(projectId: string, now = new Date()): Promise<number> {
  const agg = await prisma.aiCreditEntry.aggregate({
    where: { projectId, kind: "GRANTED", createdAt: { gte: monthStart(now) } },
    _sum: { amountMicroUsd: true },
  });
  return creditsFromMicro(agg._sum.amountMicroUsd ?? 0);
}

export type AiCreditStatus = {
  /** Credits left (never below 0). */
  left: number;
  /** Everything ever given: the pot plus grants. */
  total: number;
  usedPct: number;
  /** How many more credits a site admin may grant this month. */
  grantableThisMonth: number;
  pending: { id: string; credits: number; createdAt: string } | null;
  lastDecision: { status: AiCreditRequestStatus; credits: number; grantedCredits: number | null; note: string | null; decidedAt: string } | null;
};

export async function getAiCreditStatus(projectId: string): Promise<AiCreditStatus> {
  await ensureIdeaPot(projectId);
  const [all, given, granted, requests] = await Promise.all([
    prisma.aiCreditEntry.aggregate({ where: { projectId }, _sum: { amountMicroUsd: true } }),
    prisma.aiCreditEntry.aggregate({ where: { projectId, amountMicroUsd: { gt: 0 } }, _sum: { amountMicroUsd: true } }),
    grantedThisMonthCredits(projectId),
    prisma.aiCreditRequest.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  const left = Math.max(0, creditsFromMicro(all._sum.amountMicroUsd ?? 0));
  const total = creditsFromMicro(given._sum.amountMicroUsd ?? 0);
  const pending = requests.find((r) => r.status === "PENDING");
  const decided = requests.find((r) => r.status !== "PENDING" && r.decidedAt);
  return {
    left,
    total,
    usedPct: total > 0 ? Math.min(100, Math.round(((total - left) / total) * 100)) : 0,
    grantableThisMonth: Math.max(0, monthlyGrantCapCredits() - granted),
    pending: pending ? { id: pending.id, credits: pending.credits, createdAt: pending.createdAt.toISOString() } : null,
    lastDecision: decided
      ? { status: decided.status, credits: decided.credits, grantedCredits: decided.grantedCredits, note: decided.decisionNote, decidedAt: decided.decidedAt!.toISOString() }
      : null,
  };
}

export type CreditRequestError = "invalid_amount" | "motivation_required" | "already_pending" | "cap_reached";

/** A project lead applies for more credits. Callers check the lead role first. */
export async function requestAiCredits(
  projectId: string,
  userId: string,
  credits: number,
  motivation: string,
): Promise<{ ok: true; id: string } | { ok: false; error: CreditRequestError }> {
  const text = motivation.trim().slice(0, 2000);
  if (!Number.isInteger(credits) || credits < 1) return { ok: false, error: "invalid_amount" };
  if (text.length < 10) return { ok: false, error: "motivation_required" };
  const [pending, granted] = await Promise.all([
    prisma.aiCreditRequest.count({ where: { projectId, status: "PENDING" } }),
    grantedThisMonthCredits(projectId),
  ]);
  if (pending > 0) return { ok: false, error: "already_pending" };
  const room = monthlyGrantCapCredits() - granted;
  if (room <= 0) return { ok: false, error: "cap_reached" };
  if (credits > room) return { ok: false, error: "invalid_amount" };
  const row = await prisma.aiCreditRequest.create({ data: { projectId, requestedById: userId, credits, motivation: text } });
  return { ok: true, id: row.id };
}

export type CreditDecision = { approve: true; credits: number; note?: string } | { approve: false; note?: string };

/**
 * A site admin's decision. Approving grants at most what's left of the
 * project's monthly cap; the grant's grantKey makes a double submit grant once.
 * Returns the project and requester so the caller can notify and revalidate.
 */
export async function decideAiCreditRequest(requestId: string, adminId: string, decision: CreditDecision) {
  const request = await prisma.aiCreditRequest.findUnique({ where: { id: requestId }, include: { project: { select: { id: true, slug: true, title: true } } } });
  if (!request || request.status !== "PENDING") return { ok: false as const, error: "not_pending" as const };
  const note = decision.note?.trim().slice(0, 500) || null;

  if (!decision.approve) {
    const res = await prisma.aiCreditRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "REJECTED", decidedById: adminId, decidedAt: new Date(), decisionNote: note },
    });
    if (res.count === 0) return { ok: false as const, error: "not_pending" as const };
    return { ok: true as const, request, granted: 0 };
  }

  const room = monthlyGrantCapCredits() - (await grantedThisMonthCredits(request.projectId));
  const credits = Math.min(Math.floor(decision.credits), room);
  if (!Number.isFinite(credits) || credits < 1) return { ok: false as const, error: "cap_reached" as const };

  const done = await prisma.$transaction(async (tx) => {
    const res = await tx.aiCreditRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "APPROVED", grantedCredits: credits, decidedById: adminId, decidedAt: new Date(), decisionNote: note },
    });
    if (res.count === 0) return false;
    await tx.aiCreditEntry.create({
      data: { projectId: request.projectId, kind: "GRANTED", amountMicroUsd: credits * MICRO_USD_PER_CREDIT, grantKey: `request:${requestId}`, createdById: adminId },
    });
    return true;
  });
  if (!done) return { ok: false as const, error: "not_pending" as const };
  return { ok: true as const, request, granted: credits };
}
