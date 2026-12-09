// AI-motorns steg 9 (#552) as pure rules: no database, so they can be
// unit-tested. lib/aiJobs.ts runs them.

// The fills, plus the admin API's background ops (#584), one section each.
export const AI_JOB_KINDS = ["idea", "uppstart", "lansering", "etablera", "skala", "impact", "admin-gate-brief", "admin-market-scan"] as const;
export type AiJobKind = (typeof AI_JOB_KINDS)[number];

export const isAiJobKind = (v: string): v is AiJobKind => (AI_JOB_KINDS as readonly string[]).includes(v);

/** Why a job stopped before it was done. */
export type AiJobStopReason = "cancelled" | "paused" | "cost_cap" | "call_cap" | "attempts";

/** A job's lease: renewed before every call, so it only lapses when the process is gone. */
export const AI_JOB_LEASE_MS = 5 * 60_000;
/** A job is taken at most this many times (the first run plus restarts). */
export const AI_JOB_MAX_ATTEMPTS = 3;
/** A QUEUED job nobody started this long after it was made is picked up by the sweep. */
export const AI_JOB_QUEUED_GRACE_MS = 2 * 60_000;

// 100 credits = $1 (lib/aiCredits.ts), so one credit is 10 000 micro-dollars.
const MICRO_PER_CREDIT = 10_000;

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * The cap per job. The Idé fill does more (web search for the market scan),
 * so it gets more room. Measured 2026-12-07: an Idé fill costs about 23
 * credits and the whole journey about 50.
 */
export function aiJobCaps(kind: AiJobKind, env: Record<string, string | undefined> = process.env): { maxCalls: number; maxCostMicroUsd: number } {
  if (kind === "idea") {
    return { maxCalls: num(env.AI_JOB_IDEA_MAX_CALLS, 25), maxCostMicroUsd: num(env.AI_JOB_IDEA_MAX_CREDITS, 60) * MICRO_PER_CREDIT };
  }
  return { maxCalls: num(env.AI_JOB_PHASE_MAX_CALLS, 15), maxCostMicroUsd: num(env.AI_JOB_PHASE_MAX_CREDITS, 40) * MICRO_PER_CREDIT };
}

export type JobCheck = { cancelRequested: boolean; paused: boolean; spentMicroUsd: number; maxCostMicroUsd: number };

/** Checked before every call a job makes. The call cap is counted atomically in the database. */
export function stopBeforeCall(c: JobCheck): AiJobStopReason | null {
  if (c.cancelRequested) return "cancelled";
  if (c.paused) return "paused";
  if (c.spentMicroUsd >= c.maxCostMicroUsd) return "cost_cap";
  return null;
}

/** What a job still has to run: the sections it was asked for that haven't finished. */
export function remainingSections(sections: readonly string[], status: Partial<Record<string, string>>): string[] {
  return sections.filter((s) => status[s] === "pending" || status[s] === "running");
}

/** A retry while a job runs adds its sections to that job instead of starting a second one. */
export function mergeSections(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])];
}

/** How a job ends: stopped by a person or the brake is CANCELLED, a cap or crash FAILED. */
export function finalStatus(stopReason: AiJobStopReason | null, crashed: boolean): "DONE" | "FAILED" | "CANCELLED" {
  if (stopReason === "cancelled" || stopReason === "paused") return "CANCELLED";
  if (stopReason || crashed) return "FAILED";
  return "DONE";
}
