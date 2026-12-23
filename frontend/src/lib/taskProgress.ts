export type TaskProgressCard = { column: string };

export type TaskProgress = { total: number; done: number };

// A project's tasks on its card in the lists: every kanban card counts once.
// Subtasks don't count, so "done" is the same number as "klara" on the
// project page and Stöd (lib/workSoFar.ts).
//
// TodoItem/TodoList are left out on purpose: their only surface is due dates
// in the project calendar, not work the project does together.
export function computeTaskProgress(cards: TaskProgressCard[]): TaskProgress {
  return { total: cards.length, done: cards.filter((c) => c.column === "DONE").length };
}

// For lists with many projects: one query for all their cards, grouped here.
// extraDone: finished GitHub work per slug that isn't a card (#927), which the
// project page counts too.
export function computeTaskProgressByProject(
  cards: (TaskProgressCard & { projectSlug: string })[],
  extraDone: ReadonlyMap<string, number> = new Map(),
): Map<string, TaskProgress> {
  const bySlug = new Map<string, TaskProgressCard[]>();
  for (const card of cards) {
    const group = bySlug.get(card.projectSlug) ?? [];
    group.push(card);
    bySlug.set(card.projectSlug, group);
  }
  const result = new Map<string, TaskProgress>();
  for (const slug of new Set([...bySlug.keys(), ...extraDone.keys()])) {
    const { total, done } = computeTaskProgress(bySlug.get(slug) ?? []);
    const extra = extraDone.get(slug) ?? 0;
    result.set(slug, { total: total + extra, done: done + extra });
  }
  return result;
}
