// Provresor (Niklas 2026-12-28), the pure part: three things to do with two
// questions each, then three questions at the end.
export const QUESTIONS = [2, 2, 2, 3] as const;
export const LAST = 3;
export const MAX_TEXT = 2000;
export const MAX_NOTES = 400;
export const KEY = "gt:provresa";
export const EVENT = "gt:provresa";

export type Position = { task: number; question: number };
export type JourneyState = Position & { started: boolean; done: boolean; stopped: boolean; wiped: boolean; watch: boolean };

/** The place after an answer, or null when it was the last one. */
export function next({ task, question }: Position): Position | null {
  if (question + 1 < QUESTIONS[task]) return { task, question: question + 1 };
  return task < LAST ? { task: task + 1, question: 0 } : null;
}

/** "2027-01-20" → the end of that day in Sweden, and everything gone eleven days later. */
export function dates(until: string, now: Date): { openUntil: Date; deleteAt: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return null;
  const openUntil = new Date(`${until}T22:59:59Z`);
  if (Number.isNaN(openUntil.getTime()) || openUntil < now || openUntil.getTime() > now.getTime() + 90 * 86_400_000) return null;
  return { openUntil, deleteAt: new Date(openUntil.getTime() + 11 * 86_400_000) };
}
