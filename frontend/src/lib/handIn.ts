import { prisma } from "@/lib/prisma";
import { hasProjectRole, isCardClaimant, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { clearCardNeedsHelp } from "@/lib/cardHelp";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { computeCardPayees } from "@/lib/payoutMath";

// "Jag är klar" from the map and Min dag (#1000), the same as on the task card:
// how it went is written on the card, steps left count as done, and the card
// goes through the board's own move (Review for a lead to approve, or Done for
// a lead). Whoever approves must have something to read, so words are needed
// from everyone but a lead, whose card nobody waits to approve.

export type HandIn = { ok: true; column: string } | { ok: false; error: string };
export const MAX_HAND_IN = 5000;

export async function handInCard(cardId: string, userId: string, raw: unknown): Promise<HandIn> {
  const text = typeof raw === "string" ? raw.trim().slice(0, MAX_HAND_IN) : "";
  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { assigneeId: true, openToPublic: true, column: true, project: { select: { id: true } }, subtasks: { select: { id: true, done: true, completedById: true } } },
  });
  if (!card || !((await isRealMember(card.project.id, userId)) || isCardClaimant(card, userId))) return { ok: false, error: "not_allowed" };
  if (card.assigneeId !== userId) return { ok: false, error: "not_yours" };
  // Already handed in or done: a second press never approves anything.
  if (card.column === "REVIEW" || card.column === "DONE") return { ok: false, error: "gone" };
  const isLead = await hasProjectRole(card.project.id, userId, PROJECT_LEAD_ROLES);
  if (!isLead && !text) return { ok: false, error: "words" };
  // A lead's card pays at once: shared work goes through the card, which shows who gets what first.
  const payees = computeCardPayees({ tokenValue: 1, subtasks: card.subtasks.map((s) => ({ completedById: s.done ? s.completedById : userId })), assigneeId: userId });
  if (isLead && payees.some((p) => p.userId !== userId)) return { ok: false, error: "shared" };

  const said = text ? await prisma.kanbanCardComment.create({ data: { cardId, authorId: userId, body: text }, select: { id: true } }) : null;
  const left = card.subtasks.filter((s) => !s.done).map((s) => s.id);
  if (left.length) await prisma.kanbanCardSubtask.updateMany({ where: { id: { in: left } }, data: { done: true, completedById: userId, completedAt: new Date() } });
  const res = await moveKanbanCard(cardId, "DONE", userId);
  if ("error" in res) {
    // Refused: nothing has changed, so the next try doesn't say it twice.
    if (left.length) await prisma.kanbanCardSubtask.updateMany({ where: { id: { in: left } }, data: { done: false, completedById: null, completedAt: null } });
    if (said) await prisma.kanbanCardComment.deleteMany({ where: { id: said.id } });
    return { ok: false, error: String(res.error) };
  }
  // Finished, so nobody needs to come and help any more.
  await clearCardNeedsHelp(cardId, userId);
  return { ok: true, column: res.card.column };
}
