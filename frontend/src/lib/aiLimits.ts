import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { getAiParticipantUser } from "@/lib/aiParticipant";
import { creditMonthStart, MICRO_USD_PER_CREDIT, type AiCreditTarget } from "@/lib/aiCredits";
import type { AiInitiator } from "@/lib/aiTasks";

// Limits within an account (AI-motorns plan steg 8, #518, Niklas 2026-12-07:
// "Bygg med förslagen"). Neither one person nor the background may use up a
// project's credits, and nobody may use up the introduction pool alone:
//
//   person_share        a person's own calls (initiator USER) may charge a
//                       project at most 50 % of its base this month. Someone
//                       alone in the project is exempt.
//   background_share    background jobs and agents (BACKGROUND, AGENT) may
//                       charge a project at most 40 % of its base this month.
//   intro_person_month  a person may charge the introduction pool at most
//                       100 credits a month, whatever the task.
//
// A project's base for the month is what it had when the month began plus
// what it was given during the month (the Idé pot, granted applications,
// later rewards): what's spent this month doesn't shrink it, so the shares
// are of a fixed amount. Months are UTC months, like the pools'.
// Everything is counted from the AiCall log (steg 2) and the credit ledger
// (steg 5); the rules below are pure and tested on their own.

export type AiLimitReason = "person_share" | "background_share" | "intro_person_month";

function numEnv(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const personSharePct = () => Math.min(100, numEnv("AI_PERSON_SHARE_PCT", 50));
export const backgroundSharePct = () => Math.min(100, numEnv("AI_BACKGROUND_SHARE_PCT", 40));
export const introPersonMonthlyMicro = () => Math.round(numEnv("AI_INTRO_PERSON_MONTHLY_CREDITS", 100) * MICRO_USD_PER_CREDIT);

/** The project's base for the month: its balance when the month began (never below 0) plus what it was given since. */
export function monthBaseMicro(balanceAtMonthStartMicro: number, grantedThisMonthMicro: number): number {
  return Math.max(0, balanceAtMonthStartMicro) + Math.max(0, grantedThisMonthMicro);
}

export type LimitFacts = {
  target: AiCreditTarget;
  initiator: AiInitiator;
  hasUser: boolean;
  /** Project accounts only. */
  baseMicro?: number;
  /** This month, on this project: the person's own (USER) calls / the background's. */
  personSpentMicro?: number;
  backgroundSpentMicro?: number;
  /** One real member (the AI participant not counted). */
  solo?: boolean;
  /** This month, on the introduction pool: the person's calls. */
  introPersonSpentMicro?: number;
};

/** Which limit, if any, refuses the call. Equal to the limit already refuses: the next call would go over. */
export function limitReason(f: LimitFacts): AiLimitReason | null {
  if (f.target.account === "INTRO_POOL") {
    return f.hasUser && (f.introPersonSpentMicro ?? 0) >= introPersonMonthlyMicro() ? "intro_person_month" : null;
  }
  if (f.target.account !== "PROJECT") return null;
  const base = f.baseMicro ?? 0;
  if (f.initiator === "USER") {
    if (!f.hasUser || f.solo) return null;
    return (f.personSpentMicro ?? 0) >= (base * personSharePct()) / 100 ? "person_share" : null;
  }
  return (f.backgroundSpentMicro ?? 0) >= (base * backgroundSharePct()) / 100 ? "background_share" : null;
}

// ─── Reading the facts ──────────────────────────────────────────────────────

async function sumCalls(where: Parameters<typeof prisma.aiCall.aggregate>[0]["where"]): Promise<number> {
  const agg = await prisma.aiCall.aggregate({ where: { outcome: "OK", ...where }, _sum: { costMicroUsd: true } });
  return agg._sum.costMicroUsd ?? 0;
}

export async function projectMonthBaseMicro(projectId: string, monthStart: Date): Promise<number> {
  const [before, given] = await Promise.all([
    prisma.aiCreditEntry.aggregate({ where: { account: "PROJECT", projectId, createdAt: { lt: monthStart } }, _sum: { amountMicroUsd: true } }),
    prisma.aiCreditEntry.aggregate({ where: { account: "PROJECT", projectId, createdAt: { gte: monthStart }, amountMicroUsd: { gt: 0 } }, _sum: { amountMicroUsd: true } }),
  ]);
  return monthBaseMicro(before._sum.amountMicroUsd ?? 0, given._sum.amountMicroUsd ?? 0);
}

export async function isSoloProject(projectId: string): Promise<boolean> {
  const ai = await getAiParticipantUser();
  const members = await prisma.projectMember.count({ where: { projectId, role: { not: "FOLLOWER" }, userId: { not: ai.id } } });
  return members <= 1;
}

const projectCalls = (projectId: string, since: Date) => ({ chargedTo: "project", projectId, createdAt: { gte: since } });

/**
 * The gate's check (getAiClientFor): reads only what the call's limit needs.
 * Fails open on a database error, like the balance check; the balance and the
 * site cap still hold.
 */
export async function checkAiLimits(target: AiCreditTarget, initiator: AiInitiator, userId: string | null, now = new Date()): Promise<AiLimitReason | null> {
  const since = creditMonthStart(now);
  try {
    if (target.account === "INTRO_POOL") {
      if (!userId) return null;
      const introPersonSpentMicro = await sumCalls({ chargedTo: "intro-pool", userId, createdAt: { gte: since } });
      return limitReason({ target, initiator, hasUser: true, introPersonSpentMicro });
    }
    if (target.account !== "PROJECT") return null;
    const { projectId } = target;
    if (initiator === "USER") {
      if (!userId || (await isSoloProject(projectId))) return null;
      const [baseMicro, personSpentMicro] = await Promise.all([
        projectMonthBaseMicro(projectId, since),
        sumCalls({ ...projectCalls(projectId, since), userId, initiator: "USER" }),
      ]);
      return limitReason({ target, initiator, hasUser: true, baseMicro, personSpentMicro, solo: false });
    }
    const [baseMicro, backgroundSpentMicro] = await Promise.all([
      projectMonthBaseMicro(projectId, since),
      sumCalls({ ...projectCalls(projectId, since), initiator: { in: ["BACKGROUND", "AGENT"] } }),
    ]);
    return limitReason({ target, initiator, hasUser: !!userId, baseMicro, backgroundSpentMicro });
  } catch (err) {
    logger.error("ai limits: check failed", { account: target.account, initiator, err: String(err) });
    return null;
  }
}

/** For AI-inställningar: how much of your share of the project you've used this month. null when you're alone in it. */
export async function getPersonShareStatus(projectId: string, userId: string, now = new Date()): Promise<{ usedPct: number; sharePct: number } | null> {
  if (await isSoloProject(projectId)) return null;
  const since = creditMonthStart(now);
  const [base, spent] = await Promise.all([
    projectMonthBaseMicro(projectId, since),
    sumCalls({ ...projectCalls(projectId, since), userId, initiator: "USER" }),
  ]);
  const share = (base * personSharePct()) / 100;
  return { usedPct: share > 0 ? Math.min(100, Math.round((spent / share) * 100)) : 100, sharePct: personSharePct() };
}
