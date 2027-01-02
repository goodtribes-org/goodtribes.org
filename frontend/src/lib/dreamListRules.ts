import type { ProjectPhase } from "@prisma/client";
import { NEED_FORMS, type NeedForm } from "@/lib/projectNeedRules";
import { DISPLAY_PHASES, phaseIndex } from "@/lib/projectPhase";

// The dreams on Upptäck (/projects) and the projects to join on Förverkliga
// (#1117): one list, where the ones that need something now come first. Pure.

/** What one dream needs right now, read from what its team has already said. */
export type DreamNeed = "tasks" | "driver" | "skills" | "open" | "start" | "results" | "none";

export type DreamRow = {
  kind: "project" | "given";
  id: string;
  title: string;
  /** Times as numbers: the rows are cached as JSON. */
  created: number;
  updated: number;
  phase: ProjectPhase;
  archived: boolean;
  /** Free first tasks anyone can take now. */
  tasks: number;
  seeksDriver: boolean;
  open: boolean;
  skills: number;
  forms: NeedForm[];
  /** Reviewed results. */
  results: number;
  people: number;
  sdgGoals: number[];
};

/** Everything that is true about it, the most useful first. */
export function needsOf(r: DreamRow): DreamNeed[] {
  if (r.archived) return r.results ? ["results"] : ["none"];
  const out: DreamNeed[] = [];
  if (r.tasks) out.push("tasks");
  if (r.seeksDriver) out.push("driver");
  if (r.skills) out.push("skills");
  if (r.open) out.push("open");
  if (!out.length && phaseIndex(r.phase) === 0) out.push("start");
  if (r.results) out.push("results");
  return out.length ? out : ["none"];
}

const ORDER: readonly DreamNeed[] = ["tasks", "driver", "skills", "open", "start", "results", "none"];

// ?behov=. The four last are older addresses: any sought skill, or one form of help (#708).
export const NEED_CHOICES = ["tasks", "any", "driver", "open", "results", ...NEED_FORMS] as const;
export type NeedChoice = (typeof NEED_CHOICES)[number];
export const SORTS = ["need", "far", "alpha", "new", "top", "trending"] as const;
export type DreamSort = (typeof SORTS)[number];

/** A project someone can join now: it has said what it needs, or is open to everyone. */
export function hasWayIn(r: DreamRow): boolean {
  return r.kind === "project" && !r.archived && (r.tasks > 0 || r.seeksDriver || r.skills > 0 || r.open);
}

export type DreamFilters = { behov?: NeedChoice; phase?: ProjectPhase; sdg?: number };

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find((x) => x === v);
export const parseNeedChoice = (v: unknown) => oneOf(NEED_CHOICES, v);
export const parseSort = (v: unknown): DreamSort => oneOf(SORTS, v) ?? "need";
export const parseGoal = (v: unknown): number | undefined => (typeof v === "string" && /^([1-9]|1[0-7])$/.test(v) ? Number(v) : undefined);
/** SPRINT is shown as Dröm everywhere. */
export const parsePhase = (v: unknown): ProjectPhase | undefined => (v === "SPRINT" ? "IDEA" : oneOf(DISPLAY_PHASES.map((p) => p.value), v));

function answers(r: DreamRow, c: NeedChoice): boolean {
  const needs = needsOf(r);
  switch (c) {
    case "tasks": case "driver": case "open": case "results": return needs.includes(c);
    case "any": return needs.includes("skills");
    default: return needs.includes("skills") && r.forms.includes(c);
  }
}

export function chosen(rows: DreamRow[], f: DreamFilters): DreamRow[] {
  return rows.filter((r) =>
    (!f.behov || answers(r, f.behov))
    && (!f.phase || (r.kind === "project" && phaseIndex(r.phase) === phaseIndex(f.phase)))
    && (!f.sdg || r.sdgGoals.includes(f.sdg)));
}

export function sorted(rows: DreamRow[], sort: DreamSort, locale: string): DreamRow[] {
  const first = (r: DreamRow) => (r.archived ? ORDER.length : ORDER.indexOf(needsOf(r)[0]));
  const by: Record<DreamSort, (a: DreamRow, b: DreamRow) => number> = {
    need: (a, b) => first(a) - first(b),
    far: (a, b) => phaseIndex(b.phase) - phaseIndex(a.phase),
    alpha: (a, b) => a.title.localeCompare(b.title, locale),
    new: () => 0,
    top: (a, b) => b.people - a.people,
    trending: (a, b) => b.updated - a.updated,
  };
  return [...rows].sort((a, b) => by[sort](a, b) || b.created - a.created || a.id.localeCompare(b.id));
}

/** The line on the card: what was asked for when something was, else the most useful. */
export function shownNeed(r: DreamRow, asked?: NeedChoice): DreamNeed {
  const needs = needsOf(r);
  const want = !asked ? null : asked === "tasks" || asked === "driver" || asked === "open" || asked === "results" ? asked : "skills";
  return want && needs.includes(want) ? want : needs[0];
}

/** Only the choices that lead somewhere, so nobody picks their way to an empty list. */
export function usefulChoices(rows: DreamRow[]) {
  return {
    needs: (["tasks", "any", "driver", "open"] as const).filter((c) => rows.some((r) => answers(r, c))),
    phases: DISPLAY_PHASES.map((p) => p.value).filter((p) => rows.some((r) => phaseIndex(r.phase) === phaseIndex(p))),
    goals: [...new Set(rows.flatMap((r) => r.sdgGoals))].sort((a, b) => a - b),
  };
}
