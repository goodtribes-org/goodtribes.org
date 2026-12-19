import { stockholmTime } from "@/lib/fundingCalls/types";

// "Teamets arbete denna vecka" on Hem (Blueprint "Hem", anvandarresor resa 3):
// the team's open cards dated this week, and those already late. At most
// three rows on Hem, with the way to all of them; no ranking of people.
export const TEAM_WEEK_ROWS = 3;

export type WeekCard = { id: string; title: string; dueDate: Date; assigneeName: string | null };

/** Weeks run Monday to Monday, Swedish time (Codex review: not UTC). */
export function endOfWeek(now: Date): Date {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(now).split("-").map(Number);
  const local = new Date(Date.UTC(y, m - 1, d));
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  const monday = new Date(local.getTime() + (7 - sinceMonday) * 24 * 60 * 60 * 1000);
  return stockholmTime(`${monday.toISOString().slice(0, 10)}T00:00:00`)!;
}

/** exclude: the card Hem already recommends; it counts in the week but isn't shown twice. */
export function teamWeek(cards: WeekCard[], now: Date, { exclude }: { exclude?: string } = {}): { rows: (WeekCard & { overdue: boolean })[]; total: number } {
  const end = endOfWeek(now).getTime();
  const due = cards
    .filter((c) => c.dueDate.getTime() < end)
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
    .map((c) => ({ ...c, overdue: c.dueDate.getTime() < now.getTime() }));
  return { rows: due.filter((c) => c.id !== exclude).slice(0, TEAM_WEEK_ROWS), total: due.length };
}
