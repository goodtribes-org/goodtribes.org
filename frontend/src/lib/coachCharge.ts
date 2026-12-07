import type { ProjectPhase } from "@prisma/client";
import type { AiCreditTarget } from "@/lib/aiCredits";
import { stockholmTime } from "@/lib/fundingCalls/types";
import { toDisplayPhase } from "@/lib/projectPhase";

// Who pays for a coach turn (AI-motorns plan steg 6, #514). The coach has no
// budget of its own per person anymore: the project the person is looking at
// pays, or the introduction pool.
//
//   On a project's page, as a real member, in the Idé phase
//       → the introduction pool while it has money, then the project
//   On a project's page, as a real member, after the Idé phase
//       → the project's credits
//   Anywhere else (start page, Mitt GoodTribes, someone else's project)
//       → the introduction pool, with a limit per person and day
//
// Pure: coachTurn reads the page's project, membership and the pool's
// balance, and the gate (getAiClientFor) checks and charges what this returns.
export type CoachChargeInput = {
  pageProject: { id: string; phase: ProjectPhase } | null;
  isMember: boolean;
  introPoolHasCredits: boolean;
};

export type CoachCharge = {
  target: AiCreditTarget;
  // The project whose AI settings apply (MANUAL stops the coach there), or null.
  projectId: string | null;
  // True when the person's own daily limit on the introduction pool applies.
  dailyLimit: boolean;
};

export function coachChargeTarget({ pageProject, isMember, introPoolHasCredits }: CoachChargeInput): CoachCharge {
  if (!pageProject || !isMember) return { target: { account: "INTRO_POOL" }, projectId: null, dailyLimit: true };
  const project = { account: "PROJECT" as const, projectId: pageProject.id };
  if (toDisplayPhase(pageProject.phase) === "IDEA" && introPoolHasCredits) {
    return { target: { account: "INTRO_POOL" }, projectId: pageProject.id, dailyLimit: false };
  }
  return { target: project, projectId: pageProject.id, dailyLimit: false };
}

// How much of the introduction pool one person may use on the coach per day,
// in credits (100 credits = $1). A coach turn cost 0.76 credits on average in
// the tests on 2026-12-07, so 20 is about 25 turns. Niklas's call (#514).
const DEFAULT_COACH_DAILY_CREDITS = 20;

export function coachDailyLimitMicroUsd(): number {
  const n = Number(process.env.AI_COACH_DAILY_CREDITS);
  return Math.round((Number.isFinite(n) && n > 0 ? n : DEFAULT_COACH_DAILY_CREDITS) * 10_000);
}

// Midnight today, Swedish time: the daily limit starts over then.
export function stockholmDayStart(now: Date): Date {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return stockholmTime(`${today}T00:00:00`)!;
}
