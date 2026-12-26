// The timeline week by week (#996). Pure and unit-tested; the reading is in
// lib/timelineEvents.ts. A day is always "YYYY-MM-DD" in Swedish time, so the
// server and the browser put everything in the same week.

export type EventKind = "start" | "done" | "decision" | "person" | "event" | "milestone" | "result" | "update";
export type TimelineWho = { id: string; name: string | null; image: string | null };
export type TimelineEvent = {
  id: string;
  kind: EventKind;
  day: string;
  /** When it happened, for "since last time". Null for what is planned. */
  at: string | null;
  title: string;
  note: string | null;
  who: TimelineWho[];
  /** Where it opens: a page, or a decision's own dialog. */
  href?: string;
  target?: { decisionId: string } | { gateDecisionId: string };
};
export type TimelinePhaseMark = { phase: string; state: "done" | "current" | "coming"; day: string | null };

const DAY = 86_400_000;
export const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => isoDay(utc(day) + n * DAY);
export const swedishDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
/** The Monday of the day's week. */
export const monday = (day: string) => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));
export const weekOf = (first: string, day: string) => Math.floor((utc(day) - utc(first)) / (7 * DAY));

const MAX_AHEAD = 26;

/** The weeks shown: from the project's first to what is planned, a few ahead at least. */
export function buildWeeks(events: TimelineEvent[], start: string, today: string, marks: TimelinePhaseMark[] = []): { first: string; now: number; weeks: TimelineEvent[][] } {
  const first = monday(start);
  const now = Math.max(0, weekOf(first, today));
  const last = Math.max(now + 3, ...events.map((e) => weekOf(first, e.day)), ...marks.flatMap((m) => (m.day ? [weekOf(first, m.day)] : [])));
  const weeks: TimelineEvent[][] = Array.from({ length: Math.min(last, now + MAX_AHEAD) + 1 }, () => []);
  for (const e of [...events].sort((a, b) => (a.day + (a.at ?? "")).localeCompare(b.day + (b.at ?? "")))) weeks[weekOf(first, e.day)]?.push(e);
  return { first, now, weeks };
}

/** The next week with something in it, or this week. Quiet weeks are stepped over. */
export function nextWeek(weeks: unknown[][], from: number, dir: 1 | -1, now: number): number | null {
  for (let i = from + dir; i >= 0 && i < weeks.length; i += dir) if (weeks[i].length > 0 || i === now) return i;
  return null;
}

/**
 * Where the phases' symbols stand, in pixels. A phase stands in the week it
 * began. Without a date it stands before the first week when it has been
 * reached, and after the last one when it hasn't. Never on top of each other.
 */
export function placePhases(marks: TimelinePhaseMark[], first: string, count: number, col: number, gap: number): { lead: number; width: number; at: number[] } {
  const reached = marks.filter((m) => m.state !== "coming").length;
  let undated = -1;
  marks.forEach((m, i) => { if (i < reached && !m.day) undated = i; });
  const lead = (undated + 1) * gap;
  const end = lead + count * col;
  let tail = marks.length;
  for (let i = marks.length - 1; i >= reached; i--) {
    const d = marks[i].day;
    if (!d || weekOf(first, d) >= count) tail = i;
  }
  const at: number[] = [];
  marks.forEach((m, i) => {
    const wish = i <= undated ? i * gap + gap / 2 : i >= tail ? end + (i - tail) * gap + gap / 2 : lead + weekOf(first, m.day!) * col + col / 2;
    at.push(Math.max(wish, i ? at[i - 1] + gap : gap / 2));
  });
  return { lead, width: Math.max(end, (at.at(-1) ?? 0) + gap / 2), at };
}

// A visit is over when nobody has been here for a while. Coming back starts a
// new one, and "since last time" is counted from the end of the one before,
// but only once the person has seen what was new: a quick look at one task
// must not make a month of news disappear.
const VISIT_ENDS = 8 * 3_600_000;
export type Visit = { seenAt: Date; sinceAt: Date | null; readAt: Date | null };
export const unread = (v: Visit) => !!v.sinceAt && (!v.readAt || v.readAt <= v.sinceAt);
export function nextVisit(v: Visit | null, now: Date): Visit {
  if (!v) return { seenAt: now, sinceAt: null, readAt: null };
  const again = now.getTime() - v.seenAt.getTime() >= VISIT_ENDS;
  return { seenAt: now, sinceAt: again && !unread(v) ? v.seenAt : v.sinceAt, readAt: v.readAt };
}

/** How many of each kind, in the order they are said. */
const KINDS: EventKind[] = ["result", "milestone", "decision", "done", "person", "event", "update"];
export const countKinds = (events: TimelineEvent[]) => KINDS.map((kind) => ({ kind, n: events.filter((e) => e.kind === kind).length })).filter((x) => x.n > 0);

/** What has happened since then, newest first. What I did alone is no news to me. */
export function newsSince(events: TimelineEvent[], since: string | null, me: string | null): TimelineEvent[] {
  if (!since) return [];
  return events
    .filter((e) => e.at && e.at > since && !(e.who.length === 1 && e.who[0].id === me))
    .sort((a, b) => b.at!.localeCompare(a.at!));
}
