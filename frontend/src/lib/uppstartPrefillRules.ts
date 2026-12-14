// AI fills Idé and Uppstart straight from the dream (#723). Pure rules, unit
// tested; lib/uppstartFill.ts runs them.

export const UPPSTART_SECTION_KEYS = ["valueProposition", "mvp", "impactModel", "tasks", "plan"] as const;
type Section = (typeof UPPSTART_SECTION_KEYS)[number];

// What the Idé fill starts in Uppstart right away. The tasks wait for the
// gate, so the board doesn't fill up with the next phase's cards while the
// team is still in Idé.
export const UPPSTART_PREFILL_SECTIONS: readonly Section[] = ["valueProposition", "impactModel", "mvp", "plan"];

// Why a prefill shouldn't start, or null when it should: only the first
// full fill (not a retry of one section), only when the AI does the work
// itself (AGENT) in both phases, only while the project is still in Idé, and
// only once (no Uppstart fill has run yet). The admin API (#725) returns the
// reason as is.
export type PrefillBlocker = "retry" | "phase" | "idea_mode" | "uppstart_mode" | "already_filled";

export function prefillBlocker(p: {
  ideaMode: string;
  retry: boolean;
  phase: string;
  uppstartMode: string;
  uppstartFillExists: boolean;
}): PrefillBlocker | null {
  if (p.retry) return "retry";
  if (p.phase !== "IDEA" && p.phase !== "SPRINT") return "phase";
  if (p.ideaMode !== "AGENT") return "idea_mode";
  if (p.uppstartMode !== "AGENT") return "uppstart_mode";
  if (p.uppstartFillExists) return "already_filled";
  return null;
}

export function shouldPrefillUppstart(p: Parameters<typeof prefillBlocker>[0]): boolean {
  return prefillBlocker(p) === null;
}

// At the gate into Uppstart: the sections not already done (the prefill may
// have written them), and always the tasks. A done section isn't run again,
// so it can't fail for having nothing left to write.
export function uppstartSectionsAtGate(status: Partial<Record<string, string>>): Section[] {
  return UPPSTART_SECTION_KEYS.filter((s) => s === "tasks" || status[s] !== "done");
}
