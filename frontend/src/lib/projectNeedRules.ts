// Behov med form och tid (#708, målbildens steg B): who a project is looking
// for, in what form and for how long. A need is a sought skill
// (ProjectSkill) with three optional answers. Pure.

export const NEED_FORMS = ["ADVICE", "COCREATOR", "TASK"] as const;
export const NEED_DURATIONS = ["ONCE", "WEEKS", "ONGOING"] as const;
export type NeedForm = (typeof NEED_FORMS)[number];
export type NeedDuration = (typeof NEED_DURATIONS)[number];
export const NEED_NOTE_MAX = 200;

/** The ?behov= filter on the project list (#708): any sought skill, or one form. */
export type NeedFilter = "any" | NeedForm;
export function parseNeedFilter(v: unknown): NeedFilter | undefined {
  if (v === "any") return "any";
  return typeof v === "string" && (NEED_FORMS as readonly string[]).includes(v) ? (v as NeedForm) : undefined;
}

export type NeedInput = { form: NeedForm | null; duration: NeedDuration | null; note: string | null };

/** Reads a need from untrusted input. Unknown values become null; the note is trimmed and cut. */
export function parseNeed(raw: { form?: unknown; duration?: unknown; note?: unknown }): NeedInput {
  const pick = <T extends string>(list: readonly T[], v: unknown): T | null =>
    typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;
  const note = typeof raw.note === "string" ? raw.note.replace(/\s+/g, " ").trim().slice(0, NEED_NOTE_MAX) : "";
  return { form: pick(NEED_FORMS, raw.form), duration: pick(NEED_DURATIONS, raw.duration), note: note || null };
}

/**
 * Which sought skills to add and remove when the project's skill list is
 * saved. Skills that stay keep their row, so the form, time and note a lead
 * set in Teamet survive an edit of the project (they used to be recreated).
 */
export function diffSkills(current: readonly string[], next: readonly string[]): { add: string[]; remove: string[] } {
  const now = new Set(current);
  const wanted = new Set(next);
  return { add: [...wanted].filter((id) => !now.has(id)), remove: [...now].filter((id) => !wanted.has(id)) };
}
