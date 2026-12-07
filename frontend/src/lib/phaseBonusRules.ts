import type { PhaseGateOutcome } from "@prisma/client";

// Fasbonus (#535, epic #515) as pure rules: no database, so they can be
// unit-tested. lib/phaseBonus.ts runs them.

/** The bonus is paid this long after the gate decision. */
export const PHASE_BONUS_WAIT_DAYS = 7;
/** Percent of what each earned for work in the phase. */
export const PHASE_BONUS_RATE = 10;
/** …when a DELIVERED impact report was verified during the phase. */
export const PHASE_BONUS_RATE_CONFIRMED = 20;

const DAY = 24 * 60 * 60 * 1000;

export const bonusDueAt = (decidedAt: Date) => new Date(decidedAt.getTime() + PHASE_BONUS_WAIT_DAYS * DAY);

export const bonusRate = (impactConfirmed: boolean) => (impactConfirmed ? PHASE_BONUS_RATE_CONFIRMED : PHASE_BONUS_RATE);

/**
 * Card ledger rows that were for the work itself. A done card also pays
 * small bonuses to whoever created and approved it (mintCardCompletion);
 * those aren't work, same rule as the timeline.
 */
const NOT_WORK = ["Kortskapare-bonus:", "Godkännande-bonus:"];
export const isWorkPayout = (reason: string) => !NOT_WORK.some((b) => reason.startsWith(b));

/** One recipient's work in the phase. `earnerId` is the person or the agent. */
export type PhaseWork = { earnerId: string; tokens: number };
export type BonusLine = { earnerId: string; earned: number; bonus: number };

/**
 * Each earner's bonus: the rate of what they earned, rounded. No minimum
 * and no equal share (Niklas, 2026-12-07): whoever earned nothing, or so
 * little the bonus rounds to 0, gets nothing.
 */
export function bonusLines(work: PhaseWork[], ratePercent: number): BonusLine[] {
  const byEarner = new Map<string, number>();
  for (const w of work) byEarner.set(w.earnerId, (byEarner.get(w.earnerId) ?? 0) + w.tokens);
  return [...byEarner.entries()]
    .map(([earnerId, earned]) => ({ earnerId, earned, bonus: Math.round((earned * ratePercent) / 100) }))
    .filter((l) => l.earned > 0 && l.bonus > 0)
    .sort((a, b) => b.earned - a.earned);
}

/** The vote's options, in sortOrder: 0 = the phase was done, 1 = it wasn't. */
export type GateVote = { optionOrder: number; weight: number }[];

/** "No" only wins with more weight than "yes"; a tie keeps the decision. */
export function voteSaysNotDone(votes: GateVote): boolean {
  const yes = votes.filter((v) => v.optionOrder === 0).reduce((n, v) => n + v.weight, 0);
  const no = votes.filter((v) => v.optionOrder === 1).reduce((n, v) => n + v.weight, 0);
  return no > yes;
}

export type SettleInput = { dueAt: Date; now: Date; poll: { status: "open" | "closed"; votes: GateVote } | null };

/**
 * What to do with a waiting bonus: wait (the week isn't over, or a vote is
 * still open), cancel (the vote said the phase wasn't done) or pay.
 */
export function settleAction({ dueAt, now, poll }: SettleInput): "wait" | "pay" | "cancel" {
  if (poll) {
    if (poll.status === "open") return "wait";
    return voteSaysNotDone(poll.votes) ? "cancel" : "pay";
  }
  return now < dueAt ? "wait" : "pay";
}

/** Strategen's recommendation as a gate outcome. */
export const recommendationOutcome = (rec: string | null | undefined): PhaseGateOutcome | null =>
  rec === "continue" ? "CONTINUE" : rec === "adjust" ? "ADJUST" : rec === "pivot" ? "PIVOT" : rec === "pause" ? "PAUSE" : null;

export const MOTIVATION_ERROR = "Strategen rekommenderade något annat. Skriv kort varför ni beslutar så här.";

/** The team has the last word, but going against Strategen needs a reason. */
export function needsMotivation(recommendation: PhaseGateOutcome | null, decision: PhaseGateOutcome, note: string): boolean {
  return !!recommendation && recommendation !== decision && !note.trim();
}
