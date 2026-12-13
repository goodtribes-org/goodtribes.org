// "Varför den passar dig" (#709, målbildens steg B): an open task fits a
// person when its project seeks a skill they have marked, or works for a
// global goal they have marked. Only what the person said themselves counts,
// so the reason can always be shown to them. Pure.

export type MatchReason = { kind: "skill"; skill: string } | { kind: "sdg"; goal: number };

export const WEEKLY_TASKS_MAX = 3;

/** Why a task fits the person, or null. A sought skill beats a shared goal. */
export function matchReason(
  me: { skillIds: ReadonlySet<string>; interests: readonly number[] },
  task: { neededSkills: readonly { id: string; name: string }[]; sdgGoals: readonly number[] },
): MatchReason | null {
  const skill = task.neededSkills.find((s) => me.skillIds.has(s.id));
  if (skill) return { kind: "skill", skill: skill.name };
  const goal = task.sdgGoals.find((g) => me.interests.includes(g));
  return goal !== undefined ? { kind: "sdg", goal } : null;
}

/**
 * The tasks for a person's week: only ones that fit, skill matches before
 * shared goals, at most one per project, in the order given (newest first).
 */
export function pickWeeklyTasks<T extends { reason: MatchReason | null; projectSlug: string }>(tasks: readonly T[], max = WEEKLY_TASKS_MAX): T[] {
  const fitting = tasks.filter((t) => t.reason !== null);
  const ordered = [...fitting.filter((t) => t.reason!.kind === "skill"), ...fitting.filter((t) => t.reason!.kind === "sdg")];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const t of ordered) {
    if (seen.has(t.projectSlug)) continue;
    seen.add(t.projectSlug);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}
