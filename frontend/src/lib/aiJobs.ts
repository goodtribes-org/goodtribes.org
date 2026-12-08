import type AnthropicSdk from "@anthropic-ai/sdk";
import { after } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  AI_JOB_LEASE_MS,
  AI_JOB_MAX_ATTEMPTS,
  AI_JOB_QUEUED_GRACE_MS,
  aiJobCaps,
  finalStatus,
  mergeSections,
  remainingSections,
  stopBeforeCall,
  type AiJobKind,
  type AiJobStopReason,
} from "@/lib/aiJobRules";

// AI-motorns steg 9 (#552). The background fills (Idé, Uppstart, Lansering,
// Etablera, Skala, Impact) run as AiJob rows:
// - started with after(), so they run once the response is sent;
// - taken atomically with a lease that every call renews, so a job whose
//   process died is taken over by the sweep (/api/cron/process-outbox, a
//   CronJob in the cluster) and runs only the sections still unfinished;
// - checked before every call: cancel, the brake (flag ai-background-stop),
//   the job's cost cap and call cap.
// The fill's own status (PhaseFill, DreamConversation.fillStatus) still says
// which sections are done; this table says whether a job is alive.

export class AiJobStopped extends Error {
  constructor(public reason: AiJobStopReason) {
    super(`ai job stopped: ${reason}`);
    this.name = "AiJobStopped";
  }
}

// The background brake: "Nödbroms för bakgrunds-AI" in /site-admin/feature-flags.
// Any state but OFF stops it. Read straight from the table (with a short
// in-process cache) rather than through featureFlags' unstable_cache, so it
// works in the sweep and in after() alike.
const BRAKE_FLAG = "ai-background-stop";
let brakeCache: { at: number; on: boolean } | null = null;
export async function isBackgroundPaused(): Promise<boolean> {
  if (brakeCache && Date.now() - brakeCache.at < 10_000) return brakeCache.on;
  const row = await prisma.featureFlag.findUnique({ where: { key: BRAKE_FLAG }, select: { state: true } }).catch(() => null);
  brakeCache = { at: Date.now(), on: !!row && row.state !== "OFF" };
  return brakeCache.on;
}
/** For tests and the admin toggle: forget the cached brake state. */
export function resetBackgroundBrakeCache() {
  brakeCache = null;
}

export type AiJobParams = { projectId: string; projectSlug: string; userId: string; sections: string[] } & Record<string, unknown>;

// Runs fn after the response when inside a request, otherwise right away
// (tests, scripts).
function runSoon(fn: () => Promise<void>) {
  const safe = () => fn().catch((err) => logger.error("ai job: crashed", { err: String(err) }));
  try {
    after(safe);
  } catch {
    void safe();
  }
}

const ACTIVE: ("QUEUED" | "RUNNING")[] = ["QUEUED", "RUNNING"];

/**
 * Starts a fill as a job. One active job per project and kind: a second
 * start (two clicks, or "Försök igen" on one section while the rest run)
 * adds its sections to the running job, which picks them up before it ends.
 * With the brake on nothing starts and the caller marks the sections failed.
 */
export async function startAiJob(p: { kind: AiJobKind; params: AiJobParams }): Promise<{ ok: true; jobId: string } | { ok: false; reason: "paused" }> {
  if (await isBackgroundPaused()) return { ok: false, reason: "paused" };
  const { maxCalls, maxCostMicroUsd } = aiJobCaps(p.kind);
  // The partial unique index is the guard against a race; this read is the
  // ordinary path (and the only one where the index is missing, e.g. a
  // database made with db push).
  const active = await prisma.aiJob.findFirst({ where: { projectId: p.params.projectId, kind: p.kind, status: { in: ACTIVE } }, select: { id: true } });
  if (active) return joinActive(p);
  let jobId: string;
  try {
    const job = await prisma.aiJob.create({
      data: { projectId: p.params.projectId, kind: p.kind, params: p.params as Prisma.InputJsonObject, maxCalls, maxCostMicroUsd },
      select: { id: true },
    });
    jobId = job.id;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
    return joinActive(p);
  }
  runSoon(() => runAiJob(jobId));
  return { ok: true, jobId };
}

// Adds the sections to the project's active job of this kind.
async function joinActive(p: { kind: AiJobKind; params: AiJobParams }): Promise<{ ok: true; jobId: string } | { ok: false; reason: "paused" }> {
  const active = await prisma.aiJob.findFirst({ where: { projectId: p.params.projectId, kind: p.kind, status: { in: ACTIVE } }, select: { id: true, params: true } });
  if (!active) return startAiJob(p); // it just ended: start a fresh one
  const params = active.params as AiJobParams;
  await prisma.aiJob.update({
    where: { id: active.id },
    data: { params: { ...params, sections: mergeSections(params.sections ?? [], p.params.sections) } as Prisma.InputJsonObject },
  });
  runSoon(() => runAiJob(active.id));
  return { ok: true, jobId: active.id };
}

// Takes the job if nobody holds it: QUEUED, or RUNNING with a lapsed lease.
async function claim(jobId: string, now: Date): Promise<boolean> {
  const taken = await prisma.aiJob.updateMany({
    where: {
      id: jobId,
      attempts: { lt: AI_JOB_MAX_ATTEMPTS },
      OR: [{ status: "QUEUED" }, { status: "RUNNING", leaseUntil: { lt: now } }],
    },
    data: { status: "RUNNING", attempts: { increment: 1 }, leaseUntil: new Date(now.getTime() + AI_JOB_LEASE_MS), startedAt: now },
  });
  return taken.count > 0;
}

async function runners() {
  return (await import("@/lib/aiJobRunners")).AI_JOB_RUNNERS;
}

/** Runs a job until its sections are done or it is stopped. Safe to call more than once. */
export async function runAiJob(jobId: string, now = new Date()): Promise<void> {
  if (!(await claim(jobId, now))) return;
  const claimed = await prisma.aiJob.findUnique({ where: { id: jobId }, select: { kind: true } });
  if (!claimed) return; // deleted with its project
  const runner = (await runners())[claimed.kind as AiJobKind];
  let crashed: string | null = null;
  try {
    // Rounds: a retry merged in while the job ran is picked up here.
    for (let round = 0; round < 3; round++) {
      const job = await prisma.aiJob.findUnique({ where: { id: jobId } });
      if (!job || job.stopReason || job.cancelRequestedAt) break;
      const params = job.params as AiJobParams;
      const todo = remainingSections(params.sections, await runner.status(params));
      if (!todo.length) break;
      await runner.run(params, todo, jobId);
    }
  } catch (err) {
    crashed = String(err);
    logger.error("ai job: run failed", { jobId, err: crashed });
  }
  await finish(jobId, crashed);
}

// Ends a job: whatever it didn't get to is marked failed (with the usual
// "Försök igen"), and the reason it stopped is kept for the page.
async function finish(jobId: string, crashed: string | null, forcedReason?: AiJobStopReason) {
  const job = await prisma.aiJob.findUnique({ where: { id: jobId } });
  if (!job || (job.status !== "RUNNING" && job.status !== "QUEUED")) return;
  const reason = (forcedReason ?? (job.stopReason as AiJobStopReason | null) ?? (job.cancelRequestedAt ? "cancelled" : null)) as AiJobStopReason | null;
  const params = job.params as AiJobParams;
  const runner = (await runners())[job.kind as AiJobKind];
  const left = remainingSections(params.sections, await runner.status(params));
  if (left.length) await runner.markFailed(params, left);
  await prisma.aiJob.updateMany({
    where: { id: jobId, status: { in: ACTIVE } },
    data: { status: finalStatus(reason, !!crashed), stopReason: reason, lastError: crashed?.slice(0, 500) ?? null, finishedAt: new Date(), leaseUntil: null },
  });
}

/**
 * Checked before every call a job makes (wired into the gate through
 * withJobGuard). Throws AiJobStopped when the job was cancelled, the brake
 * is on, or it reached its cost or call cap, and renews the lease otherwise.
 * Spend is summed from AiCall, which is written right after each response,
 * so a job can overshoot its cap by at most the call in flight.
 */
export async function beforeJobCall(jobId: string): Promise<void> {
  const job = await prisma.aiJob.findUnique({ where: { id: jobId }, select: { status: true, cancelRequestedAt: true, maxCostMicroUsd: true } });
  if (!job || job.status !== "RUNNING") return;
  const [paused, spent] = await Promise.all([
    isBackgroundPaused(),
    prisma.aiCall.aggregate({ where: { jobId }, _sum: { costMicroUsd: true } }),
  ]);
  const reason = stopBeforeCall({ cancelRequested: !!job.cancelRequestedAt, paused, spentMicroUsd: spent._sum.costMicroUsd ?? 0, maxCostMicroUsd: job.maxCostMicroUsd });
  if (reason) return stop(jobId, reason);
  const counted = await prisma.$executeRaw`
    UPDATE "AiJob" SET "calls" = "calls" + 1, "leaseUntil" = ${new Date(Date.now() + AI_JOB_LEASE_MS)}, "updatedAt" = NOW()
    WHERE id = ${jobId} AND "calls" < "maxCalls"`;
  if (!counted) return stop(jobId, "call_cap");
}

async function stop(jobId: string, reason: AiJobStopReason): Promise<never> {
  await prisma.aiJob.updateMany({ where: { id: jobId, stopReason: null }, data: { stopReason: reason } });
  logger.info("ai job: stopped", { jobId, reason });
  throw new AiJobStopped(reason);
}

/** The gate's client for a job: every messages.create asks beforeJobCall first. */
export function withJobGuard(client: AnthropicSdk, jobId: string): AnthropicSdk {
  // Agent runs (steg 14b) carry a jobId too, but aren't AiJob rows.
  if (jobId.startsWith("agent:")) return client;
  const create = client.messages.create.bind(client.messages) as (...args: unknown[]) => Promise<unknown>;
  const messages = Object.create(client.messages, {
    create: { value: async (...args: unknown[]) => { await beforeJobCall(jobId); return create(...args); } },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}

/**
 * "Avbryt": the running job stops before its next call. A job nobody is
 * running (still queued, or its process gone) ends at once.
 */
export async function cancelAiJob(jobId: string, userId: string): Promise<boolean> {
  const now = new Date();
  const marked = await prisma.aiJob.updateMany({
    where: { id: jobId, status: { in: ACTIVE }, cancelRequestedAt: null },
    data: { cancelRequestedAt: now, cancelRequestedById: userId },
  });
  if (!marked.count) return false;
  const job = await prisma.aiJob.findUnique({ where: { id: jobId }, select: { status: true, leaseUntil: true } });
  if (job && (job.status === "QUEUED" || !job.leaseUntil || job.leaseUntil < now)) await finish(jobId, null, "cancelled");
  return true;
}

/**
 * The sweep: takes over jobs whose process is gone and starts queued jobs
 * nobody started. A job that has used its attempts ends as failed.
 */
export async function resumeAiJobs(now = new Date(), limit = 10): Promise<{ resumed: number; failed: number }> {
  const stale = await prisma.aiJob.findMany({
    where: {
      OR: [
        { status: "RUNNING", leaseUntil: { lt: now } },
        { status: "QUEUED", createdAt: { lt: new Date(now.getTime() - AI_JOB_QUEUED_GRACE_MS) } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true, attempts: true },
  });
  let resumed = 0;
  let failed = 0;
  for (const j of stale) {
    try {
      if (j.attempts >= AI_JOB_MAX_ATTEMPTS) {
        await finish(j.id, null, "attempts");
        failed++;
      } else {
        await runAiJob(j.id, now);
        resumed++;
      }
    } catch (err) {
      logger.error("ai job: resume failed", { jobId: j.id, err: String(err) });
    }
  }
  return { resumed, failed };
}

export type FillJobState = {
  // A live job: the page keeps waiting instead of calling a slow section failed.
  active: { id: string; cancelRequested: boolean } | null;
  // Why the latest job stopped early, if it did in the last day.
  stopped: AiJobStopReason | null;
};

export async function fillJobState(projectId: string, kind: AiJobKind): Promise<FillJobState> {
  const latest = await prisma.aiJob.findFirst({
    where: { projectId, kind },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, cancelRequestedAt: true, stopReason: true, finishedAt: true },
  });
  if (!latest) return { active: null, stopped: null };
  if (latest.status === "QUEUED" || latest.status === "RUNNING") return { active: { id: latest.id, cancelRequested: !!latest.cancelRequestedAt }, stopped: null };
  const recent = latest.finishedAt && Date.now() - latest.finishedAt.getTime() < 24 * 60 * 60_000;
  return { active: null, stopped: recent ? ((latest.stopReason as AiJobStopReason | null) ?? null) : null };
}
