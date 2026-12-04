// Tidsplanen (#435 del 2): dates for the decisions a project still has to
// take. Pure helpers, shared by Arbetsytan's page, its actions and the tests.
// A date is keyed by the decision, not by a row, since most decisions still
// to take aren't rows yet (see DecisionDate in prisma/schema/decisions.prisma).

export const DECISION_KEY_RE = /^(gate|step|poll|dec):[A-Za-z0-9_-]{1,64}$/;
/** How many dates one project can hold; far more than a real plan needs. */
export const MAX_DECISION_DATES = 60;
/** Decisions due within this many days are marked. */
export const SOON_DAYS = 3;

export const decisionKey = {
  gate: (phase: string) => `gate:${phase}`,
  step: (stepKey: string) => `step:${stepKey}`,
  poll: (id: string) => `poll:${id}`,
  decision: (id: string) => `dec:${id}`,
};

export type PlannedDecision = { key: string; now: boolean };

/** A date as YYYY-MM-DD, from the calendar day it falls on (no time zone shift). */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(today: Date, days: number): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  return isoDay(d);
}

/**
 * A proposed schedule, by rules (no model call): decisions that can be taken
 * now get the coming week, every other day from day 3; later ones follow a
 * week apart from day 14, in the order the path takes them; the decision
 * point that ends the phase comes a week after the last of them. Only keys
 * without a date get one; dates already set are never moved.
 */
export function proposeSchedule(items: PlannedDecision[], existing: Record<string, string>, today: Date): Record<string, string> {
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  const unique = items.filter((i) => DECISION_KEY_RE.test(i.key) && !seen.has(i.key) && seen.add(i.key));
  const nowOnes = unique.filter((i) => i.now);
  const gates = unique.filter((i) => !i.now && i.key.startsWith("gate:"));
  const later = unique.filter((i) => !i.now && !i.key.startsWith("gate:"));
  nowOnes.forEach((i, n) => { if (!existing[i.key]) out[i.key] = addDays(today, 3 + 2 * n); });
  later.forEach((i, n) => { if (!existing[i.key]) out[i.key] = addDays(today, 14 + 7 * n); });
  gates.forEach((i, n) => { if (!existing[i.key]) out[i.key] = addDays(today, 14 + 7 * (later.length + n)); });
  return out;
}

/** Whole days from today to a YYYY-MM-DD date (negative when it has passed). */
export function daysUntil(day: string, today: Date): number {
  const [y, m, d] = day.split("-").map(Number);
  const due = Date.UTC(y, m - 1, d);
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - base) / 86_400_000);
}

/** Dated decisions first, earliest first; the undated keep their order after them. */
export function sortByDate<T extends { key: string }>(items: T[], dates: Record<string, string | undefined>): T[] {
  return items
    .map((item, i) => ({ item, i, d: dates[item.key] }))
    .sort((a, b) => (a.d && b.d ? a.d.localeCompare(b.d) || a.i - b.i : a.d ? -1 : b.d ? 1 : a.i - b.i))
    .map((x) => x.item);
}

/** Parse YYYY-MM-DD strictly; null for anything else or an impossible date. */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  if (y < 2000 || y > 2100) return null;
  return date;
}
