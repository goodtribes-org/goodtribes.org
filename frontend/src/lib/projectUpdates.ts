import type { ProjectRole, ProjectUpdateStatus } from "@prisma/client";

// Projektuppdateringar (#469, from Linear's project updates): the team's own
// word on how it's going — a few lines and a status — next to the automatic
// pulse. Stored as a BlogPost with a status. The reminder in "Att göra" is
// computed when the list is shown, no cron. Pure rules here, so Att göra,
// the write page and the tests read the same ones.

// Who may write an update: everyone in the team, not only the leads (Niklas,
// 2026-12-06). Followers aren't the team. Site admins are checked by the caller.
export function canWriteUpdateRole(role: ProjectRole | string | null | undefined): boolean {
  return !!role && role !== "FOLLOWER";
}

export const PROJECT_UPDATE_STATUSES = ["ON_TRACK", "NEEDS_HELP", "STILL"] as const satisfies readonly ProjectUpdateStatus[];

export function isProjectUpdateStatus(v: unknown): v is ProjectUpdateStatus {
  return typeof v === "string" && (PROJECT_UPDATE_STATUSES as readonly string[]).includes(v);
}

// A reminder when nobody has written for this long.
export const UPDATE_INTERVAL_DAYS = 14;
// "Påminn mig om en vecka".
export const UPDATE_SNOOZE_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

// Whether a project's leads should see the reminder now. Only published
// projects; a new one gets the interval to get going before the first
// reminder. Any post counts as an update (also one without a status): the
// reminder is about writing, not about the form.
export function updateDue(
  p: { publishedAt: Date | null; updateSnoozedUntil: Date | null; lastPostAt: Date | null },
  now: number,
): boolean {
  if (!p.publishedAt) return false;
  const since = Math.max(p.publishedAt.getTime(), p.lastPostAt?.getTime() ?? 0);
  if (now - since < UPDATE_INTERVAL_DAYS * DAY) return false;
  return (p.updateSnoozedUntil?.getTime() ?? 0) <= now;
}

export function updateSnoozeUntil(now: number): Date {
  return new Date(now + UPDATE_SNOOZE_DAYS * DAY);
}

// Whole days since the last post (or since publishing), for "Senaste för 15 dagar sedan".
export function daysSince(d: Date, now: number): number {
  return Math.max(0, Math.floor((now - d.getTime()) / DAY));
}

// What happened since the last update, for the draft. Plain facts the draft
// may use; it must not add anything that isn't here.
export type UpdateMaterial = {
  project: string;
  since: Date | null;
  doneCards: string[];
  decisions: string[];
  newPeople: string[];
  status: ProjectUpdateStatus | null;
  neededSkills: string[];
};

export function hasMaterial(m: UpdateMaterial): boolean {
  return m.doneCards.length + m.decisions.length + m.newPeople.length > 0;
}
