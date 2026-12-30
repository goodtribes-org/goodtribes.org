import { stockholmTime } from "@/lib/fundingCalls/types";
import { swedishDay } from "@/lib/timelineRules";

// Kalender in one place (#1073). Pure and tested. A day is "YYYY-MM-DD" in
// Swedish time, wherever the server stands.

export type CalendarKind = "task" | "meeting" | "event" | "milestone" | "last";
export type CalendarEntry = {
  id: string;
  kind: CalendarKind;
  day: string;
  time: string | null;
  title: string;
  text: string | null;
  href: string | null;
  done: boolean;
  removable: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** The month's weeks, Monday first, with the days around it that fill them. month is 0–11. */
export function monthWeeks(year: number, month: number): string[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, w) => Array.from({ length: 7 }, (_, d) => key(new Date(Date.UTC(year, month, 1 - lead + w * 7 + d)))));
}

/** Year and month from the address, or this month in Sweden for anything else. */
export function readMonth(year: number, month: number, now: Date): { year: number; month: number } {
  if (Number.isInteger(year) && year >= 1970 && year <= 2200 && Number.isInteger(month) && month >= 0 && month <= 11) return { year, month };
  const [y, m] = swedishDay(now).split("-").map(Number);
  return { year: y, month: m - 1 };
}

/** The clock in Sweden. Midnight means that nobody gave a time. */
export function timeOf(d: Date): string | null {
  const s = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return s === "00:00" ? null : s;
}

// Until this moment (#1073) the clock someone wrote was saved as if it were UTC.
const READ_AS_SWEDISH_FROM = new Date("2026-12-30T14:02:00Z");

/** The moment as it was meant, also for an event written before its clock was read as Swedish. */
export const asWritten = (saved: Date, createdAt: Date): Date =>
  createdAt < READ_AS_SWEDISH_FROM ? (stockholmTime(saved.toISOString().slice(0, 19)) ?? saved) : saved;

/** Day, then those without a time, then the clock. */
export const inOrder = (a: CalendarEntry, b: CalendarEntry) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title, "sv");

export const comingUp = (all: CalendarEntry[], today: string, count: number) => all.filter((e) => e.day >= today && !e.done).sort(inOrder).slice(0, count);

const TYPES = ["meeting", "deadline", "custom", "milestone"];
const LOCAL = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;

/** A new event or milestone from the form; what is written there is Swedish time. */
export function eventInput(f: FormData) {
  const text = (name: string, max: number) => { const v = f.get(name); return typeof v === "string" ? v.trim().slice(0, max) : ""; };
  const title = text("title", 200), description = text("description", 2000) || null, type = text("type", 20) || "custom";
  if (!title || !TYPES.includes(type)) return null;
  if (type === "milestone") {
    const day = text("dueDate", 10);
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(day) : null;
    return { type: "milestone" as const, title, description, dueDate: dueDate && !Number.isNaN(+dueDate) ? dueDate : null, day: dueDate ? day : null };
  }
  const start = text("startsAt", 19), end = text("endsAt", 19);
  const startsAt = LOCAL.test(start) ? stockholmTime(start) : null;
  if (!startsAt || Number.isNaN(+startsAt)) return null;
  const endsAt = LOCAL.test(end) ? stockholmTime(end) : null;
  return { type: type as "meeting" | "deadline" | "custom", title, description, startsAt, endsAt: endsAt && endsAt > startsAt ? endsAt : null, day: start.slice(0, 10) };
}
