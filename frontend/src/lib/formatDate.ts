// Dates as the site writes them (sidgranskningen 2026-12-01): "1 december
// 2026" in Swedish, "1 December 2026" in English. toLocaleDateString("sv-SE")
// without options gives ISO ("2026-12-01"), which is what most pages showed.

const tag = (locale: string | undefined) => (locale?.startsWith("en") ? "en-GB" : "sv-SE");

export function formatDate(d: Date | string | number | null | undefined, locale?: string): string {
  if (d === null || d === undefined || d === "") return "";
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(tag(locale), { day: "numeric", month: "long", year: "numeric" });
}

// Short, for dense lists: "1 dec. 2026" (the year only when it isn't this year).
export function formatShortDate(d: Date | string | number | null | undefined, locale?: string, now: Date = new Date()): string {
  if (d === null || d === undefined || d === "") return "";
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(tag(locale), { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}
