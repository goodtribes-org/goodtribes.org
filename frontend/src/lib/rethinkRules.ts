import { dependentsOf } from "@/lib/fieldDependencies";
import { swedishDay } from "@/lib/timelineRules";

// "Vi har tänkt om" (#1100): the rules, pure and tested in rethinkRules.test.ts.
// Reading and writing is in lib/rethinks.ts.

/** For the whole rethink, one text or five. */
export const RETHINK_TOKENS = 20;
export const RETHINK_HOW = ["INTERVIEW", "TEST", "TOLD", "OTHER"] as const;
export type RethinkHow = (typeof RETHINK_HOW)[number];
export type RethinkChange = { field: string; before: string; after: string };
export const MAX_WORDS = 1000;
const MAX_FOLLOW_UPS = 3;

/** Half to the one who came to the insight, half to the one who wrote; one person gets it all. */
export function rethinkShares(r: { tokens: number; insightById: string; writtenById: string }): { userId: string; tokens: number; part: "insight" | "texts" | "both" }[] {
  if (r.tokens <= 0) return [];
  if (r.insightById === r.writtenById) return [{ userId: r.writtenById, tokens: r.tokens, part: "both" }];
  return [
    { userId: r.insightById, tokens: r.tokens / 2, part: "insight" },
    { userId: r.writtenById, tokens: r.tokens / 2, part: "texts" },
  ];
}

/** One rethink pays per phase and month (Swedish time). */
export const payKeyFor = (phase: string, at: Date) => `${phase}:${swedishDay(at).slice(0, 7)}`;

/** Someone else in the team has to read it before anything is paid. */
export function mayRead(r: { tokens: number; readAt: Date | null; insightById: string; writtenById: string }, userId: string, inTeam: boolean): boolean {
  return inTeam && r.tokens > 0 && !r.readAt && userId !== r.insightById && userId !== r.writtenById;
}

/** Texts that build on the changed ones and may no longer fit. Empty and already changed ones aren't asked about. */
export function followUps(changed: string[], values: Record<string, string | null | undefined>): { field: string; because: string }[] {
  const out: { field: string; because: string }[] = [];
  for (const because of changed) {
    for (const field of dependentsOf(because)) {
      if (field.startsWith("page:") || changed.includes(field) || !values[field]?.trim() || out.some((o) => o.field === field)) continue;
      out.push({ field, because });
    }
  }
  return out.slice(0, MAX_FOLLOW_UPS);
}

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);

/** Less than 60 % of the old words are left: a new thought, not polish. A text that only grew keeps its words. */
export function bigChange(before: string | null | undefined, after: string | null | undefined): boolean {
  const a = words(before ?? "");
  const b = words(after ?? "");
  if (a.size < 3 || b.size < 3) return false;
  return [...a].filter((w) => b.has(w)).length / a.size < 0.6;
}

export const FIRST_TRIES = ["ask", "small", "measure", "cost", "reach", "story"] as const;
export type FirstTry = (typeof FIRST_TRIES)[number];
const TRY_FOR: Record<string, FirstTry> = {
  "leanCanvas.customerSegments": "ask",
  "leanCanvas.earlyAdopters": "ask",
  "leanCanvas.jobsToBeDone": "ask",
  "leanCanvas.alternatives": "ask",
  "leanCanvas.solution": "small",
  "leanCanvas.keyMetrics": "measure",
  "leanCanvas.impact": "measure",
  "leanCanvas.costStructure": "cost",
  "leanCanvas.revenueStreams": "cost",
  "leanCanvas.channels": "reach",
  "leanCanvas.uniqueValueProposition": "story",
  "leanCanvas.unfairAdvantage": "story",
};

/** Two small ways to try the new path, by fixed rules: they work without AI. */
export function firstTries(changed: string[]): FirstTry[] {
  return [...new Set([...changed.flatMap((f) => TRY_FOR[f] ?? []), "ask" as const, "small" as const])].slice(0, 2);
}
