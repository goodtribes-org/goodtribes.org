// Min dag (#988): my own order over everything I've taken on, in every
// project. Pure, tested in myDayRules.test.ts.
//
// Nothing here is a status: the board says how a card stands, and this only
// says which of four boxes it lies in for me. The box is worked out from what
// is already known (dates, the card's column, "Behöver hjälp", and what I've
// put off with Påminn senare), so there is nothing to keep in step. Where I
// have moved something myself (DayChoice, #1044) goes before all of that.

export const DAY_BOXES = ["now", "plan", "help", "later"] as const;
export type DayBox = (typeof DAY_BOXES)[number];
export type DayReason = "overdue" | "dueToday" | "dueSoon" | "doing" | "first" | "answer" | "due" | "phaseNow" | "priority" | "own" | "helpAsked" | "putOff" | "noDate" | "review" | "decision";

export type DayItem = {
  /** task = a card, item = a point on a project's list, own = a private note,
      answer = someone waits for my answer (id is the row's own key). */
  kind: "task" | "item" | "own" | "answer";
  id: string;
  title: string;
  due: Date | null;
  /** The card's column; null for the other two. */
  column: string | null;
  priority: string | null;
  needsHelp: boolean;
  awaiting: boolean;
  /** The card is work for the phase its project is in. */
  phaseNow: boolean;
};
/** chosen: I put it in this box myself. */
export type Placed<T> = T & { reason: DayReason; until: Date | null; chosen: boolean };
export type Day<T> = Record<DayBox, Placed<T>[]> & { waiting: Placed<T>[] };

/** The key Påminn senare uses for the same row in Att göra (todoKey). */
export const dayKey = (x: { kind: string; id: string }) => (x.kind === "answer" ? x.id : `${x.kind}:${x.id}`);
export const SOON_DAYS = 3;
/** Stars for today: few enough to be done. */
export const MAX_STARS = 3;
export const MAX_GOAL = 140;

const swedishDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" });
/** Today in Sweden, YYYY-MM-DD. */
export const dayOf = (now: Date) => swedishDay.format(now);
/** Whole days left, by the Swedish calendar: due today is 0, not late. */
export function daysLeft(due: Date, now: Date): number {
  return Math.round((Date.parse(swedishDay.format(due)) - Date.parse(swedishDay.format(now))) / 86_400_000);
}

const WEIGHTY = ["high", "urgent", "showstopper"];
const WEIGHT = ["showstopper", "urgent", "high", "normal", "low"];

export function place(x: DayItem, now: Date): [DayBox, DayReason] {
  if (x.kind === "answer") return ["now", "answer"];
  if (x.needsHelp) return ["help", "helpAsked"];
  const left = x.due ? daysLeft(x.due, now) : null;
  if (left !== null && left < 0) return ["now", "overdue"];
  if (left === 0) return ["now", "dueToday"];
  if (left !== null && left <= SOON_DAYS) return ["now", "dueSoon"];
  if (x.column === "DOING") return ["now", "doing"];
  if (left !== null) return ["plan", "due"];
  if (x.kind !== "task") return ["plan", "own"];
  if (x.priority && WEIGHTY.includes(x.priority)) return ["plan", "priority"];
  if (x.phaseNow && x.column !== "BACKLOG") return ["plan", "phaseNow"];
  return ["later", "noDate"];
}

/** Every item in exactly one place. putOff: what I've pushed; choices: where I've moved it. Both by dayKey. */
export function buildDay<T extends DayItem>(items: T[], putOff: Map<string, Date>, now: Date, choices: Map<string, DayBox> = new Map()): Day<T> {
  const day: Day<T> = { now: [], plan: [], help: [], later: [], waiting: [] };
  for (const x of items) {
    const until = putOff.get(dayKey(x)) ?? null;
    // Handed in, or waiting for a decision: nothing for me to do right now.
    if (x.column === "REVIEW") day.waiting.push({ ...x, reason: "review", until: null, chosen: false });
    else if (x.awaiting) day.waiting.push({ ...x, reason: "decision", until: null, chosen: false });
    // My own choice goes before every rule.
    else if (until && until > now) day.later.push({ ...x, reason: "putOff", until, chosen: false });
    else {
      const [box, reason] = place(x, now);
      const mine = choices.get(dayKey(x));
      // The reason stays: a late task is late wherever I put it.
      day[mine ?? box].push({ ...x, reason, until: null, chosen: !!mine });
    }
  }
  const weight = (x: T) => (x.priority ? WEIGHT.indexOf(x.priority) : 3);
  const order = (a: Placed<T>, b: Placed<T>) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity) || weight(a) - weight(b) || 0;
  // Infinity - Infinity is NaN, which || reads as "equal": weight decides.
  for (const box of DAY_BOXES) day[box].sort(order);
  day.later.sort((a, b) => (a.until?.getTime() ?? 0) - (b.until?.getTime() ?? 0));
  return day;
}

/** Nothing pressing: one good thing to begin with, so the day has a start. */
export function withFirst<T extends DayItem>(day: Day<T>): Day<T> {
  // Once I have moved things about, the order is mine.
  if (day.now.length || DAY_BOXES.some((b) => day[b].some((x) => x.chosen))) return day;
  for (const box of ["plan", "later"] as const) {
    const first = day[box].find((x) => x.kind === "task" && x.reason !== "putOff" && x.column !== "BACKLOG");
    if (first) return { ...day, now: [{ ...first, reason: "first" }], [box]: day[box].filter((x) => x !== first) };
  }
  return day;
}
