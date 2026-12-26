// What the task card (#990) says and offers, worked out from the card and who
// is looking. Pure, tested in taskCardRules.test.ts. The server decides what
// is allowed; this only decides what to show.
import { computeCardPayees } from "@/lib/payoutMath";

export type TaskView = "github" | "free" | "mine" | "theirs" | "handedIn" | "approve" | "done";
export type TaskCardFacts = { column: string; assigneeId: string | null; source?: string };

export function taskView(c: TaskCardFacts, me: string | null, isLead: boolean): TaskView {
  if (c.source === "github") return "github";
  if (c.column === "DONE") return "done";
  if (c.column === "REVIEW") return isLead ? "approve" : "handedIn";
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
export function onePayee(c: { assigneeId: string | null; tokens: number; steps: { completedById?: string | null }[] }): { userId: string; tokens: number } | null {
  const payees = computeCardPayees({ tokenValue: c.tokens, subtasks: c.steps.map((s) => ({ completedById: s.completedById ?? null })), assigneeId: c.assigneeId });
  return payees.length === 1 && payees[0].userId === c.assigneeId ? { userId: payees[0].userId, tokens: Math.round(payees[0].tokens * 10) / 10 } : null;
}

/** What the person who did it wrote last: shown first to whoever approves. */
export function resultComment<T extends { authorId: string }>(c: { column: string; assigneeId: string | null }, comments: T[]): T | null {
  return c.column === "REVIEW" ? ([...comments].reverse().find((x) => x.authorId === c.assigneeId) ?? null) : null;
}
