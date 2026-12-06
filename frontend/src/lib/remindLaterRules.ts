// Påminn senare (#485, förslag 4): pure rules, importable from client
// components. lib/remindLater.ts has the database side.

import { stockholmTime } from "@/lib/fundingCalls/types";

export const REMIND_CHOICES = ["tomorrow", "week"] as const;
export type RemindChoice = (typeof REMIND_CHOICES)[number];

export function isRemindChoice(v: unknown): v is RemindChoice {
  return typeof v === "string" && (REMIND_CHOICES as readonly string[]).includes(v);
}

// Back at 07:00 Swedish time, one day or seven days from today — a morning,
// not "exactly 24 hours after you clicked at 23:40".
export function remindAt(choice: RemindChoice, now: Date): Date {
  const days = choice === "tomorrow" ? 1 : 7;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [y, m, d] = today.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1, d + days));
  return stockholmTime(`${target.toISOString().slice(0, 10)}T07:00:00`)!;
}

// A row in Att göra is pushed by "<kind>:<id>" (lib/yourTribe.ts TodoItem).
export function todoKey(item: { kind: string; id: string }): string {
  return `${item.kind}:${item.id}`;
}

export function isTodoKey(v: unknown): v is string {
  return typeof v === "string" && /^[a-zA-Z]{1,30}:[\w-]{1,120}$/.test(v);
}
