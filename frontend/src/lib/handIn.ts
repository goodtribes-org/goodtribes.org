import { prisma } from "@/lib/prisma";
import { isCardClaimant, isRealMember } from "@/lib/authz";
import { clearCardNeedsHelp } from "@/lib/cardHelp";
import { moveKanbanCard, type MoveOverrides } from "@/lib/kanbanMove";
import { approverIn } from "@/lib/ownApproval";
import { mayFinish } from "@/lib/ownApprovalRules";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import { finishOnCard, handInSeen } from "@/lib/taskCardRules";

// "Jag är klar" on the card, the map and Min dag (#1000): how it went is
// written on the card and it goes through the board's own move (Review for a
// lead to approve, or Done for whoever may approve their own, #1113). Whoever
// approves must have something to read, so words are needed from everyone
// whose card waits for someone else. Steps still open are ticked only from the card, which
// shows them first. What the person had in front of them (`seen`) must still
// hold when it is saved: a new responsible person or a new step stops it.

type Moved = Extract<Awaited<ReturnType<typeof moveKanbanCard>>, { ok: boolean }>;
export type HandIn = { ok: true; column: string; comment: Moved["comment"] } | { ok: false; error: string };
export const MAX_HAND_IN = 5000;

export async function handInCard(cardId: string, userId: string, raw: unknown, opts: { tickSteps?: boolean; seen?: string; overrides?: MoveOverrides } = {}): Promise<HandIn> {
  const text = typeof raw === "string" ? raw.trim().slice(0, MAX_HAND_IN) : "";
  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: {
      assigneeId: true, createdById: true, forManyFromId: true, openToPublic: true, column: true, priority: true, lockedTokenValue: true, handedInAt: true, handInCommentId: true,
      project: { select: { id: true } },
      subtasks: { select: { id: true, done: true, completedById: true } },
      comments: { where: { hiddenAt: null }, select: { id: true } },
    },
  });
  if (!card || !((await isRealMember(card.project.id, userId)) || isCardClaimant(card, userId))) return { ok: false, error: "not_allowed" };
  if (card.assigneeId !== userId) return { ok: false, error: "not_yours" };
  // Already handed in or done: a second press never approves anything.
  if (card.column === "REVIEW" || card.column === "DONE") return { ok: false, error: "gone" };
  const ticked = card.subtasks.map((s) => (s.done ? s : { ...s, done: true, completedById: userId }));
  const alone = mayFinish({ ...card, subtasks: ticked }, await approverIn(card.project.id, userId));
  if (!alone && !text) return { ok: false, error: "words" };
  const steps = opts.tickSteps ? ticked : card.subtasks;
  // A lead who has seen who gets what (the payout dialog) sends their choices along.
  const overrides = alone ? opts.overrides : undefined;
  if (!overrides && finishOnCard(steps, userId, alone)) return { ok: false, error: "onCard" };

  const words = card.comments.some((c) => c.id === card.handInCommentId) ? card.handInCommentId : null;
  const seen = opts.seen ?? handInSeen({ ...card, handInCommentId: words, tokens: card.lockedTokenValue ?? getPriorityTokenValue(card.priority), steps: card.subtasks });
  const res = await moveKanbanCard(cardId, "DONE", userId, overrides, { from: card.column, seen, handIn: { text } });
  if ("error" in res) return { ok: false, error: String(res.error) };
  // Finished, so nobody needs to come and help any more.
  await clearCardNeedsHelp(cardId, userId);
  return { ok: true, column: res.card.column, comment: res.comment };
}
