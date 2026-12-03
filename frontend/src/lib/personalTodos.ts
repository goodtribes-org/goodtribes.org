import { prisma } from "@/lib/prisma";
import { isRealMember } from "@/lib/authz";
import { cleanTodoText } from "@/lib/personalTodoText";

// Min lista (#421): a member's own small to-dos in a project's workspace.
// Decided by Niklas 2026-12-03: only the owner sees the list, it can't be
// handed to someone else, and ticking a thing off pays nothing — the kanban
// cards pay. The list also shows your open subtasks on cards you've taken,
// but those are still ticked off on the card, so payouts stay the board's.

export { MAX_TODO_TEXT, cleanTodoText } from "@/lib/personalTodoText";
export const MAX_OPEN_TODOS = 50;
/** How long a ticked-off thing stays visible, so you see what you've done. */
export const DONE_VISIBLE_DAYS = 7;

export type AddTodoResult = { ok: true; id: string } | { ok: false; error: "empty" | "forbidden" | "card" | "full" };

/** Adds a thing to `userId`'s own list in a project. Only real members have one. */
export async function addPersonalTodo(userId: string, projectId: string, text: unknown, cardId?: string | null): Promise<AddTodoResult> {
  const clean = cleanTodoText(text);
  if (!clean) return { ok: false, error: "empty" };
  if (!(await isRealMember(projectId, userId))) return { ok: false, error: "forbidden" };
  if (cardId) {
    const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, project: { id: projectId } }, select: { id: true } });
    if (!card) return { ok: false, error: "card" };
  }
  const open = await prisma.personalTodo.count({ where: { userId, projectId, doneAt: null } });
  if (open >= MAX_OPEN_TODOS) return { ok: false, error: "full" };
  const row = await prisma.personalTodo.create({ data: { userId, projectId, text: clean, cardId: cardId || null }, select: { id: true } });
  return { ok: true, id: row.id };
}

export type WorkspaceTodos = {
  todos: { id: string; text: string; done: boolean; card: { id: string; title: string } | null }[];
  subtasks: { id: string; title: string; cardId: string; cardTitle: string }[];
};

/** What the workspace's Todo tile shows a member: their own list (open first,
 *  ticked-off ones for a week) and their open subtasks on cards they've taken. */
export async function getWorkspaceTodos(userId: string, projectId: string, slug: string, now = new Date()): Promise<WorkspaceTodos> {
  const since = new Date(now.getTime() - DONE_VISIBLE_DAYS * 86_400_000);
  const [todos, subtasks] = await Promise.all([
    prisma.personalTodo.findMany({
      where: { userId, projectId, OR: [{ doneAt: null }, { doneAt: { gte: since } }] },
      orderBy: [{ createdAt: "asc" }],
      take: MAX_OPEN_TODOS + 20,
      select: { id: true, text: true, doneAt: true, card: { select: { id: true, title: true } } },
    }),
    prisma.kanbanCardSubtask.findMany({
      where: { done: false, card: { projectSlug: slug, assigneeId: userId, column: { not: "DONE" } } },
      orderBy: [{ card: { createdAt: "asc" } }, { order: "asc" }],
      take: 20,
      select: { id: true, title: true, card: { select: { id: true, title: true } } },
    }),
  ]);
  return {
    // Open things first (oldest on top), then this week's ticked-off ones.
    todos: [...todos.filter((x) => !x.doneAt), ...todos.filter((x) => x.doneAt)].map((x) => ({ id: x.id, text: x.text, done: !!x.doneAt, card: x.card })),
    subtasks: subtasks.map((s) => ({ id: s.id, title: s.title, cardId: s.card.id, cardTitle: s.card.title })),
  };
}
