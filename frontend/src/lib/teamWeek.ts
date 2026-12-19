// "Teamets arbete denna vecka" on Hem (Blueprint "Hem", anvandarresor resa 3):
// the team's open cards dated this week, and those already late. At most
// three rows on Hem, with the way to all of them; no ranking of people.
export const TEAM_WEEK_ROWS = 3;

export type WeekCard = { id: string; title: string; dueDate: Date; assigneeName: string | null };

/** Weeks run Monday to Monday, UTC (the same weeks as lib/funnelMetrics.ts). */
export function endOfWeek(now: Date): Date {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const sinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  return new Date(day + (7 - sinceMonday) * 24 * 60 * 60 * 1000);
}

export function teamWeek(cards: WeekCard[], now: Date): { rows: (WeekCard & { overdue: boolean })[]; total: number } {
  const end = endOfWeek(now).getTime();
  const due = cards
    .filter((c) => c.dueDate.getTime() < end)
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
    .map((c) => ({ ...c, overdue: c.dueDate.getTime() < now.getTime() }));
  return { rows: due.slice(0, TEAM_WEEK_ROWS), total: due.length };
}
