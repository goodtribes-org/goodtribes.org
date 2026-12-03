// Text rules for Min lista (#421), safe to import from client components
// (lib/personalTodos.ts needs the database, this doesn't).
export const MAX_TODO_TEXT = 200;

/** Trimmed, whitespace collapsed, capped — or null when nothing is left. */
export function cleanTodoText(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const t = text.replace(/\s+/g, " ").trim().slice(0, MAX_TODO_TEXT).trim();
  return t || null;
}
