// What the task card (#990) says and offers, worked out from the card and who
// is looking. Pure, tested in taskCardRules.test.ts. The server decides what
// is allowed; this only decides what to show.
import { computeCardPayees } from "@/lib/payoutMath";

export type TaskView = "github" | "free" | "mine" | "theirs" | "handedIn" | "approve" | "done";
export type TaskCardFacts = { column: string; assigneeId: string | null; source?: string };

export function taskView(c: TaskCardFacts, me: string | null, /** ownApprovalRules.mayFinish: a lead, but not for their own work unless they may. */ mayApprove: boolean): TaskView {
  if (c.source === "github") return "github";
  if (c.column === "DONE") return "done";
  if (c.column === "REVIEW") return mayApprove ? "approve" : "handedIn";
  if (!c.assigneeId) return "free";
  return c.assigneeId === me ? "mine" : "theirs";
}

/** Ticking this step finishes the list, and the server then hands the card in by itself. */
export function isLastStep(steps: { id: string; done: boolean }[], id: string): boolean {
  return steps.every((s) => s.done || s.id === id) && steps.some((s) => s.id === id && !s.done);
}

/**
 * The one person an approval pays for the work, when the button can say it
 * plainly. Null when it is shared, nobody, or someone the card doesn't show
 * as its assignee: then the payout dialog shows who gets what first.
 */
export function onePayee(c: { forManyFromId?: string | null; assigneeId: string | null; tokens: number; steps: { completedById?: string | null }[] }): { userId: string; tokens: number } | null {
  const payees = computeCardPayees({ tokenValue: c.tokens, subtasks: c.steps.map((s) => ({ completedById: s.completedById ?? null })), assigneeId: c.assigneeId, forManyFromId: c.forManyFromId });
  return payees.length === 1 && payees[0].userId === c.assigneeId ? { userId: payees[0].userId, tokens: Math.round(payees[0].tokens * 10) / 10 } : null;
}

/** What the person wrote as they handed it in: shown first to whoever approves. An earlier comment never stands in for it. */
export function resultComment<T extends { id: string }>(c: { column: string; handInCommentId?: string | null }, comments: T[]): T | null {
  return c.column === "REVIEW" && c.handInCommentId ? (comments.find((x) => x.id === c.handInCommentId) ?? null) : null;
}

/** Which hand-in a card holds: a move asked for before the latest one is refused. */
export const handInVersion = (c: { handedInAt?: Date | string | null }): string | null => (c.handedInAt ? new Date(c.handedInAt).toISOString() : null);

/**
 * Which hand-in, and which payout, a lead has in front of them (#1000). Sent
 * back with the approval, so it only counts for what they read.
 */
export function handInSeen(c: { handedInAt?: Date | string | null; handInCommentId?: string | null; assigneeId: string | null; tokens: number; steps: { id: string; completedById?: string | null }[] }): string {
  return JSON.stringify([handInVersion(c), c.handInCommentId ?? null, c.assigneeId, c.tokens, c.steps.map((s) => [s.id, s.completedById ?? null]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1))]);
}

/** Finishing needs the card itself: steps are still open there, or shared work that is paid at once shows who gets what first. */
export function finishOnCard(steps: { done: boolean; completedById?: string | null }[], me: string, /** It goes straight to Done (mayFinish). */ alone: boolean): boolean {
  return steps.some((s) => !s.done) || (alone && steps.some((s) => s.completedById && s.completedById !== me));
}
