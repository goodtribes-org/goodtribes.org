import type { DreamHandoverAskBy, DreamHandoverAskStatus } from "@prisma/client";

// Who takes over a released dream (#667, Niklas 2026-12-12), the pure part.
// Applies to everything that looks for a new owner (Project.abandonedAt):
//   1. The founder picks: asks someone, or gives it to someone who asked.
//   2. If the founder asks nobody within FOUNDER_ASK_DAYS, the platform asks
//      the holder of the most Tribe Tokens.
//   3. A no, or no answer within ANSWER_DAYS, moves on to the next holder.
//   4. When every holder has been asked, the first who asked to take it over
//      gets it (and if nobody has yet, the first who does).

export const FOUNDER_ASK_DAYS = 7;
export const ANSWER_DAYS = 7;
const DAY = 86_400_000;

export type HandoverAsk = { userId: string; askedBy: DreamHandoverAskBy; status: DreamHandoverAskStatus; expiresAt: Date };
export type TokenHolder = { userId: string; tokens: number; firstAt: Date };
export type Interest = { userId: string; createdAt: Date };

export type HandoverStep =
  | { kind: "wait"; reason: "founder" | "answer"; until: Date }
  | { kind: "wait"; reason: "no_interest" }
  | { kind: "ask"; userId: string }
  | { kind: "give"; userId: string };

/** When a question asked now must be answered. */
export const answerDeadline = (now: Date) => new Date(now.getTime() + ANSWER_DAYS * DAY);

/** When the platform starts asking if the founder hasn't. */
export const founderDeadline = (releasedAt: Date) => new Date(releasedAt.getTime() + FOUNDER_ASK_DAYS * DAY);

/** An open question past its deadline counts as a no. */
export const isOpen = (a: HandoverAsk, now: Date) => a.status === "OPEN" && a.expiresAt > now;

/** Holders in the order they're asked: most tokens first; on a tie, who got tokens first. */
export function tokenOrder(holders: TokenHolder[]): TokenHolder[] {
  return [...holders].filter((h) => h.tokens > 0).sort((a, b) => b.tokens - a.tokens || a.firstAt.getTime() - b.firstAt.getTime());
}

export function nextHandoverStep(p: {
  releasedAt: Date;
  now: Date;
  ownerId: string;
  asks: HandoverAsk[];
  holders: TokenHolder[];
  interests: Interest[];
}): HandoverStep {
  const open = p.asks.find((a) => isOpen(a, p.now));
  if (open) return { kind: "wait", reason: "answer", until: open.expiresAt };

  const founderAsked = p.asks.some((a) => a.askedBy === "FOUNDER");
  const founderUntil = founderDeadline(p.releasedAt);
  if (!founderAsked && p.now < founderUntil) return { kind: "wait", reason: "founder", until: founderUntil };

  // A question the founder cancelled (by asking someone else) doesn't count:
  // that person is still in the queue.
  const asked = new Set(p.asks.filter((a) => a.status !== "CANCELLED").map((a) => a.userId));
  const next = tokenOrder(p.holders).find((h) => h.userId !== p.ownerId && !asked.has(h.userId));
  if (next) return { kind: "ask", userId: next.userId };

  // Someone who said no has withdrawn their interest (declineAsk does that),
  // so whoever is left on the list still wants it.
  const first = [...p.interests].filter((i) => i.userId !== p.ownerId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
  if (first) return { kind: "give", userId: first.userId };
  return { kind: "wait", reason: "no_interest" };
}

// Who the founder may ask: a real member of the team (not the owner, not an
// agent — the caller filters those) or anyone who asked to take it over.
export type FounderAskCheck = { ok: true } | { ok: false; error: "not_founder" | "not_released" | "not_eligible" | "self" };

export function checkFounderAsk(p: { isFounder: boolean; released: boolean; targetIsOwner: boolean; targetEligible: boolean }): FounderAskCheck {
  if (!p.isFounder) return { ok: false, error: "not_founder" };
  if (!p.released) return { ok: false, error: "not_released" };
  if (p.targetIsOwner) return { ok: false, error: "self" };
  if (!p.targetEligible) return { ok: false, error: "not_eligible" };
  return { ok: true };
}

/** The reason recorded in the ownership history. */
export function handoverReason(how: "accepted_founder" | "accepted_tokens" | "first_interest"): string {
  if (how === "accepted_founder") return "Tackade ja när skaparen frågade";
  if (how === "accepted_tokens") return "Tackade ja som medskapare med flest tokens i tur";
  return "Först att anmäla intresse, efter att medskaparna fått frågan";
}
