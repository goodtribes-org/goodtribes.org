import type { ProjectPhase } from "@prisma/client";
import { DISPLAY_PHASES, toDisplayPhase } from "@/lib/projectPhase";
import type { ProjectContribution } from "@/lib/contributions";

// Märken på profilen (#536, epic #515), as pure rules: only what someone has done. No
// locked badges, no levels, no leaderboard — a badge exists only once its
// count is above zero, and it says the count as it is. Worked out from data
// that already exists (gate decisions, done cards, thanks); no table.

export type Badge =
  | { kind: "phase"; phase: ProjectPhase; projects: number }
  | { kind: "othersTasks"; count: number }
  | { kind: "thanks"; count: number };

/** Pure: the badges from the counts, in a fixed order. */
export function buildBadges(input: {
  phasesPassed: Map<ProjectPhase, number>;
  projects: Pick<ProjectContribution, "role" | "tasksDone">[];
  thanks: number;
}): Badge[] {
  const out: Badge[] = [];
  for (const { value: phase } of DISPLAY_PHASES) {
    const n = input.phasesPassed.get(phase) ?? 0;
    if (n > 0) out.push({ kind: "phase", phase, projects: n });
  }
  // Tasks in projects someone else started: helping others is the point.
  const others = input.projects.filter((p) => p.role !== "FOUNDER").reduce((n, p) => n + p.tasksDone, 0);
  if (others > 0) out.push({ kind: "othersTasks", count: others });
  if (input.thanks > 0) out.push({ kind: "thanks", count: input.thanks });
  return out;
}

/**
 * Pure: in how many projects someone was part of passing each phase — they
 * finished a card tagged with the phase, and the team went on (CONTINUE)
 * from it. Idé and the old SPRINT step count as one.
 */
export function countPhasesPassed(
  worked: { projectSlug: string; phase: ProjectPhase }[],
  passed: { projectSlug: string; fromPhase: ProjectPhase }[],
): Map<ProjectPhase, number> {
  const key = (slug: string, phase: ProjectPhase) => `${slug}|${toDisplayPhase(phase)}`;
  const went = new Set(passed.map((g) => key(g.projectSlug, g.fromPhase)));
  const seen = new Set<string>();
  const out = new Map<ProjectPhase, number>();
  for (const w of worked) {
    const k = key(w.projectSlug, w.phase);
    if (seen.has(k) || !went.has(k)) continue;
    seen.add(k);
    const phase = toDisplayPhase(w.phase);
    out.set(phase, (out.get(phase) ?? 0) + 1);
  }
  return out;
}
