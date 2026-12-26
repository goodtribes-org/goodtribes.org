import type { KanbanCard } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { publishToKanban } from "@/lib/redis";
import { isBlockedCard } from "@/lib/firstTasks";

// A first task several people can do, each for themselves (#1010). The task
// (forMany) stays open at the same address; whoever takes it gets an ordinary
// card of their own (forManyFromId), and that one is handed in, approved and
// paid like any other. That card is theirs for good: it is never given to
// someone else or opened again. Nothing here mints anything, and the database
// keeps the task free, open and unpaid (a CHECK) and one card each (unique).

/** For moves and edits that would close or give away the task itself. */
export const FOR_MANY = "for_many";
export const FOR_MANY_MESSAGE = "Uppgiften är öppen för flera, så den ligger kvar. Den som tar den får ett eget kort.";

/** The card this person already has from the task, if any. */
export const myCardFrom = (taskId: string, userId: string) =>
  prisma.kanbanCard.findFirst({ where: { forManyFromId: taskId, assigneeId: userId }, orderBy: { createdAt: "desc" }, select: { id: true } });

/**
 * Take it: a card of one's own, at most one each. Taking it again gives the
 * card one already has. Null when the task isn't open to several any more, or
 * waits for another task: one's own card would not know about that.
 */
export async function takeForMany(taskId: string, userId: string): Promise<{ cardId: string; isNew: boolean } | null> {
  const taken = await prisma.$transaction(async (tx) => {
    // One at a time per task, so two presses never make two cards.
    await tx.$queryRaw`SELECT id FROM "KanbanCard" WHERE id = ${taskId} FOR UPDATE`;
    const task = await tx.kanbanCard.findUnique({ where: { id: taskId }, include: { subtasks: { orderBy: { order: "asc" }, select: { title: true, order: true } } } });
    if (!task?.forMany) return null;
    const mine = await tx.kanbanCard.findFirst({ where: { forManyFromId: taskId, assigneeId: userId }, orderBy: { createdAt: "desc" }, select: { id: true } });
    if (mine) return { cardId: mine.id, card: null };
    if (await isBlockedCard(taskId)) return null;
    const last = await tx.kanbanCard.aggregate({ where: { projectSlug: task.projectSlug, column: "TODO" }, _max: { order: true } });
    const card = await tx.kanbanCard.create({
      data: {
        projectSlug: task.projectSlug, title: task.title, description: task.description, priority: task.priority, category: task.category,
        lockedTokenValue: task.lockedTokenValue, priorityLockedAt: task.priorityLockedAt,
        // Work in the phase, but never what a step waits for.
        phase: task.phase, dueDate: task.dueDate, decisionId: task.decisionId,
        firstTaskWhy: task.firstTaskWhy, firstTaskTime: task.firstTaskTime, firstTaskPlace: task.firstTaskPlace,
        createdById: task.createdById, createdByAi: task.createdByAi,
        column: "TODO", order: (last._max.order ?? -1) + 1,
        openToPublic: true, assigneeId: userId, claimedAt: new Date(), forManyFromId: task.id,
        subtasks: { create: task.subtasks },
      },
    });
    return { cardId: card.id, card };
  });
  if (taken?.card) publishToKanban(taken.card.projectSlug, { action: "created", card: taken.card });
  return taken && { cardId: taken.cardId, isNew: !!taken.card };
}

/**
 * Give one's own card back. The task is still open for others, so the card
 * goes away; with something written on it, it is kept in Önskelistan instead.
 */
export async function giveBackForMany(card: Pick<KanbanCard, "id" | "projectSlug">, userId: string): Promise<boolean> {
  const mine = { id: card.id, assigneeId: userId, forManyFromId: { not: null }, column: { notIn: ["REVIEW", "DONE"] } };
  const gone = await prisma.kanbanCard.deleteMany({ where: { ...mine, comments: { none: {} } } });
  if (gone.count) {
    publishToKanban(card.projectSlug, { action: "deleted", cardId: card.id });
    return true;
  }
  const kept = await prisma.kanbanCard.updateMany({ where: mine, data: { assigneeId: null, claimedAt: null, openToPublic: false, column: "BACKLOG" } });
  if (kept.count) publishToKanban(card.projectSlug, { action: "updated", card: await prisma.kanbanCard.findUnique({ where: { id: card.id } }) });
  return kept.count > 0;
}
