// The site cap's period (#738), pure — tested in __tests__/aiSitePeriod.test.ts.
//
// The Claude API money is the Team plan's API credit: $140 that arrives
// mid-month and expires a month later (the one from 14 Dec 21:04 expires
// 14 Jan). Counting the cap per calendar month put it out of step: the old
// credit was spent on 1–14 Dec, so the new one couldn't be used before 1 Jan
// and then only had two weeks left. So the cap counts per credit period:
// ANTHROPIC_CREDIT_PERIOD_ANCHOR is the time one credit arrived (ISO, e.g.
// 2026-12-14T20:04:00Z), and the periods are that time plus whole months,
// before and after. Without it, the calendar month, as before.
//
// If Anthropic moves the day the credit arrives, the anchor has to move too
// (goodtribes-secret).
//
// Claude only: the site cap counts Claude's calls (never Azure's), so the
// setting is named after Anthropic. Azure has its own caps and credit dates
// (AZURE_AI_MONTHLY_BUDGET_USD per calendar month, AZURE_AI_CREDIT_STARTS/ENDS).

export type SitePeriod = {
  start: Date;
  // Exclusive: the next period starts here.
  end: Date;
  // For the Redis keys: YYYY-MM for a calendar month, YYYY-MM-DD (the start)
  // for a credit period.
  key: string;
  kind: "calendar" | "credit";
};

/** The anchor from the environment, or null when unset or unreadable. */
export function parseSitePeriodAnchor(raw: string | undefined): Date | null {
  const s = raw?.trim();
  if (!s) return null;
  // A full date with a time, so "2026-12" or a bare number isn't read as one.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function daysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * The anchor moved n whole months (n may be negative). A day the month lacks
 * becomes its last day, always counted from the anchor itself, so the 31st
 * comes back after a short month.
 */
export function addMonthsUtc(anchor: Date, n: number): Date {
  const total = anchor.getUTCFullYear() * 12 + anchor.getUTCMonth() + n;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const day = Math.min(anchor.getUTCDate(), daysInUtcMonth(year, month));
  return new Date(Date.UTC(year, month, day, anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds()));
}

/** The period `now` is in. */
export function sitePeriod(now: Date, anchor: Date | null): SitePeriod {
  if (!anchor) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return { start, end, key: now.toISOString().slice(0, 7), kind: "calendar" };
  }
  let n = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  while (addMonthsUtc(anchor, n).getTime() > now.getTime()) n--;
  while (addMonthsUtc(anchor, n + 1).getTime() <= now.getTime()) n++;
  const start = addMonthsUtc(anchor, n);
  return { start, end: addMonthsUtc(anchor, n + 1), key: start.toISOString().slice(0, 10), kind: "credit" };
}

/** The current period from the environment (ANTHROPIC_CREDIT_PERIOD_ANCHOR). */
export function currentSitePeriod(now = new Date(), env: Record<string, string | undefined> = process.env): SitePeriod {
  return sitePeriod(now, parseSitePeriodAnchor(env.ANTHROPIC_CREDIT_PERIOD_ANCHOR));
}
