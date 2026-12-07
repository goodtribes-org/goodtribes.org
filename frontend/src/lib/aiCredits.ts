import type { AiCreditAccount, AiCreditRequestStatus, Prisma } from "@prisma/client";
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
//
// Accounts (AI-motorns plan steg 5, #511). A row belongs to a project's
// account or to one of two pools, which have no project:
//   INTRO_POOL     the introduction before a project exists (Drömguiden,
//                  Drömsamtalet), 2 000 credits a month by default
//   PLATFORM_POOL  GoodTribes' own work (the funding calls' suggestions),
//                  1 000 credits a month by default
// A pool gets its month's budget the first time it's used that month, and a
// site admin can top it up. A pool's balance is this month's rows only, so
// what's left doesn't pile up, and an empty pool pauses its AI for the rest
// of the month. A project's balance is all its rows, as before.
// Which account pays for a call: chargeTarget in lib/aiCharge.ts.
//
// Within an account, sourceRef says which money a row is ("idea-pot",
// "request:<id>", "<pool>:<YYYY-MM>", "topup:<id>", later sponsors and the
// fund). A spend draws from the oldest source with money left, the Idé pot
// first. The balance is still just the sum.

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

export type AiPoolAccount = Exclude<AiCreditAccount, "PROJECT">;
export const AI_POOLS: readonly AiPoolAccount[] = ["INTRO_POOL", "PLATFORM_POOL"];
export type AiCreditTarget = { account: "PROJECT"; projectId: string } | { account: AiPoolAccount };

export const projectTarget = (projectId: string): AiCreditTarget => ({ account: "PROJECT", projectId });

/** A pool's budget per month, in credits (intro $20 = 2 000, platform $10 = 1 000). */
export function poolMonthlyCredits(account: AiPoolAccount): number {
  return account === "INTRO_POOL"
    ? Math.round(usdEnv("AI_INTRO_POOL_MONTHLY_USD", 20) * 100)
    : Math.round(usdEnv("AI_PLATFORM_POOL_MONTHLY_USD", 10) * 100);
}

const POOL_KEY: Record<AiPoolAccount, string> = { INTRO_POOL: "intro-pool", PLATFORM_POOL: "platform-pool" };

/** The first moment of this UTC month: pools and the limits in lib/aiLimits.ts count from it. */
export function creditMonthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function monthKey(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

// The pot is created the first time it's needed, so projects that existed
// before #370 get it too (decided: a full pot for everyone). The unique
// grantKey makes two concurrent first calls create it once.
async function ensureIdeaPot(projectId: string): Promise<void> {
  await prisma.aiCreditEntry.createMany({
    data: [{ account: "PROJECT", projectId, kind: "PHASE_GRANT", sourceRef: "idea-pot", amountMicroUsd: ideaPotCredits() * MICRO_USD_PER_CREDIT, grantKey: `idea-pot:${projectId}` }],
    skipDuplicates: true,
  });
}

// A pool's month's budget, created the first time the pool is used that month.
async function ensurePoolMonth(account: AiPoolAccount, now = new Date()): Promise<void> {
  const ref = `${POOL_KEY[account]}:${monthKey(now)}`;
  await prisma.aiCreditEntry.createMany({
    data: [{ account, kind: "POOL_GRANT", sourceRef: ref, amountMicroUsd: poolMonthlyCredits(account) * MICRO_USD_PER_CREDIT, grantKey: ref }],
    skipDuplicates: true,
  });
}

function ensureAccount(target: AiCreditTarget, now: Date): Promise<void> {
  return target.account === "PROJECT" ? ensureIdeaPot(target.projectId) : ensurePoolMonth(target.account, now);
}

// The rows that make up an account's balance: all a project's rows, or a pool's rows this month.
function accountWhere(target: AiCreditTarget, now: Date): Prisma.AiCreditEntryWhereInput {
  return target.account === "PROJECT"
    ? { account: "PROJECT", projectId: target.projectId }
    : { account: target.account, createdAt: { gte: creditMonthStart(now) } };
}

async function balanceMicro(target: AiCreditTarget, now = new Date()): Promise<number> {
  await ensureAccount(target, now);
  const agg = await prisma.aiCreditEntry.aggregate({ where: accountWhere(target, now), _sum: { amountMicroUsd: true } });
  return agg._sum.amountMicroUsd ?? 0;
}

/** The gate: is there anything left on this account? A call started with credits left may finish and overshoot by one run. */
export async function hasCreditsFor(target: AiCreditTarget, now = new Date()): Promise<boolean> {
  try {
    return (await balanceMicro(target, now)) > 0;
  } catch (err) {
    // Same fail-open rule as the rate limits: a database hiccup shouldn't
    // switch AI off; the site cap still holds.
    logger.error("ai credits: balance check failed", { account: target.account, projectId: target.account === "PROJECT" ? target.projectId : null, err: String(err) });
    return true;
  }
}

export const hasAiCredits = (projectId: string) => hasCreditsFor(projectTarget(projectId));

export type AiCreditSource = { ref: string; grantedMicro: number; leftMicro: number };

type SourceRow = { sourceRef: string | null; amountMicroUsd: number; createdAt: Date };

/**
 * An account's sources and what's left of each, oldest first and the Idé pot
 * before everything. Spend that names its source comes off that source;
 * spend from before steg 5 (no sourceRef) comes off the sources in order.
 * Pure, so the drawing order is tested without a database.
 */
export function splitSources(rows: SourceRow[]): AiCreditSource[] {
  const grants = rows.filter((r) => r.amountMicroUsd > 0 && r.sourceRef);
  const order = [...new Set(
    [...grants].sort((a, b) => Number(b.sourceRef === "idea-pot") - Number(a.sourceRef === "idea-pot") || a.createdAt.getTime() - b.createdAt.getTime()).map((r) => r.sourceRef!),
  )];
  const sources = new Map<string, AiCreditSource>(order.map((ref) => [ref, { ref, grantedMicro: 0, leftMicro: 0 }]));
  let unattributed = 0;
  for (const r of rows) {
    const source = r.sourceRef ? sources.get(r.sourceRef) : undefined;
    if (r.amountMicroUsd > 0 && source) {
      source.grantedMicro += r.amountMicroUsd;
      source.leftMicro += r.amountMicroUsd;
    } else if (r.amountMicroUsd < 0 && source) {
      source.leftMicro += r.amountMicroUsd;
    } else if (r.amountMicroUsd < 0) {
      unattributed -= r.amountMicroUsd;
    }
  }
  for (const ref of order) {
    if (unattributed <= 0) break;
    const s = sources.get(ref)!;
    const take = Math.min(Math.max(0, s.leftMicro), unattributed);
    s.leftMicro -= take;
    unattributed -= take;
  }
  return order.map((ref) => sources.get(ref)!);
}

async function accountSources(target: AiCreditTarget, now = new Date()): Promise<AiCreditSource[]> {
  await ensureAccount(target, now);
  const rows = await prisma.aiCreditEntry.findMany({
    where: accountWhere(target, now),
    orderBy: { createdAt: "asc" },
    select: { sourceRef: true, amountMicroUsd: true, createdAt: true },
  });
  return splitSources(rows);
}

/** A project's sources: the Idé pot and each granted application, with what's left. */
export const getAiCreditSources = (projectId: string) => accountSources(projectTarget(projectId));

// The source a new spend draws from: the first with money left, else the last
// one (a run that overshoots), else none.
export function pickSource(sources: AiCreditSource[]): string | null {
  return (sources.find((s) => s.leftMicro > 0) ?? sources[sources.length - 1])?.ref ?? null;
}

/** Charges one AI call to an account. Called fire-and-forget from withSpendMetering. */
export async function recordCreditSpend(target: AiCreditTarget, microUsd: number, feature: string, aiCallId?: string | null): Promise<void> {
  if (microUsd <= 0) return;
  try {
    const sourceRef = pickSource(await accountSources(target));
    await prisma.aiCreditEntry.create({
      data: {
        account: target.account,
        projectId: target.account === "PROJECT" ? target.projectId : null,
        kind: "SPEND",
        sourceRef,
        amountMicroUsd: -Math.ceil(microUsd),
        feature,
        aiCallId: aiCallId ?? null,
      },
    });
  } catch (err) {
    logger.error("ai credits: could not record spend", { account: target.account, projectId: target.account === "PROJECT" ? target.projectId : null, microUsd, err: String(err) });
  }
}

export const recordAiCreditSpend = (projectId: string, microUsd: number, feature: string, aiCallId?: string | null) =>
  recordCreditSpend(projectTarget(projectId), microUsd, feature, aiCallId);

export type AiPoolStatus = {
  account: AiPoolAccount;
  /** The month's budget, in credits. */
  monthly: number;
  /** What site admins have added this month. */
  toppedUp: number;
  used: number;
  left: number;
  usedPct: number;
};

/** A pool's month: budget, top-ups, used and left, in credits. */
export async function getAiPoolStatus(account: AiPoolAccount, now = new Date()): Promise<AiPoolStatus> {
  const target: AiCreditTarget = { account };
  await ensureAccount(target, now);
  const where = accountWhere(target, now);
  const [grants, spent] = await Promise.all([
    prisma.aiCreditEntry.findMany({ where: { ...where, amountMicroUsd: { gt: 0 } }, select: { amountMicroUsd: true, grantKey: true } }),
    prisma.aiCreditEntry.aggregate({ where: { ...where, amountMicroUsd: { lt: 0 } }, _sum: { amountMicroUsd: true } }),
  ]);
  const monthlyMicro = grants.filter((g) => !g.grantKey?.startsWith("topup:")).reduce((s, g) => s + g.amountMicroUsd, 0);
  const toppedUpMicro = grants.filter((g) => g.grantKey?.startsWith("topup:")).reduce((s, g) => s + g.amountMicroUsd, 0);
  const usedMicro = Math.max(0, -(spent._sum.amountMicroUsd ?? 0));
  const totalMicro = monthlyMicro + toppedUpMicro;
  return {
    account,
    monthly: creditsFromMicro(monthlyMicro),
    toppedUp: creditsFromMicro(toppedUpMicro),
    used: Math.ceil(usedMicro / MICRO_USD_PER_CREDIT),
    left: Math.max(0, creditsFromMicro(totalMicro - usedMicro)),
    usedPct: totalMicro > 0 ? Math.min(100, Math.round((usedMicro / totalMicro) * 100)) : 0,
  };
}

/** A site admin tops up a pool for the rest of this month. */
export async function topUpAiPool(account: AiPoolAccount, credits: number, adminId: string): Promise<{ ok: true } | { ok: false; error: "invalid_amount" }> {
  const n = Math.floor(credits);
  if (!Number.isFinite(n) || n < 1 || n > 100_000) return { ok: false, error: "invalid_amount" };
  const ref = `topup:${crypto.randomUUID()}`;
  await prisma.aiCreditEntry.create({
    data: { account, kind: "POOL_GRANT", sourceRef: ref, grantKey: ref, amountMicroUsd: n * MICRO_USD_PER_CREDIT, createdById: adminId },
  });
  return { ok: true };
}

async function grantedThisMonthCredits(projectId: string, now = new Date()): Promise<number> {
  const agg = await prisma.aiCreditEntry.aggregate({
    where: { projectId, kind: "GRANTED", createdAt: { gte: creditMonthStart(now) } },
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
    prisma.aiCreditEntry.aggregate({ where: { account: "PROJECT", projectId }, _sum: { amountMicroUsd: true } }),
    prisma.aiCreditEntry.aggregate({ where: { account: "PROJECT", projectId, amountMicroUsd: { gt: 0 } }, _sum: { amountMicroUsd: true } }),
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
      data: { account: "PROJECT", projectId: request.projectId, kind: "GRANTED", sourceRef: `request:${requestId}`, amountMicroUsd: credits * MICRO_USD_PER_CREDIT, grantKey: `request:${requestId}`, createdById: adminId },
    });
    return true;
  });
  if (!done) return { ok: false as const, error: "not_pending" as const };
  return { ok: true as const, request, granted: credits };
}
