// "När?" on a new task (#992): the choice as the last day it covers, as the
// person sees it (local time), in the form a date field uses. Pure.
export type WhenChoice = "any" | "week" | "month" | "day";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function whenToDate(when: WhenChoice, day: string, now: Date): string | undefined {
  if (when === "day") return day || undefined;
  // Monday to Sunday: on a Sunday the week ends the same day.
  if (when === "week") return iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((7 - now.getDay()) % 7)));
  if (when === "month") return iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  return undefined;
}
