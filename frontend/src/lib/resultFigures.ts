import type { ImpactValueQualifier } from "@prisma/client";

// The figures on the results page. Shown as reported, one by one: nothing here
// adds them up, since a total and its periods overlap (see impactReports.ts).

type Figure = { metricValue: number; metricUnit: string | null };

// The largest text on the page: "25 000+" reads at a glance, "minst 25 000" doesn't.
export function headlineFigure(value: number, qualifier: ImpactValueQualifier, locale: string, approx: string): string {
  const number = value.toLocaleString(locale);
  if (qualifier === "AT_LEAST") return `${number}+`;
  return qualifier === "APPROXIMATE" ? `${approx} ${number}` : number;
}

// What a sum in kronor means is hard to picture, so people and things go first.
export function pickFigures<T extends Figure>(reports: T[], max: number): T[] {
  const money = (r: Figure) => /^(kr|sek|kronor)$/i.test(r.metricUnit?.trim() ?? "");
  return [...reports.filter((r) => !money(r)), ...reports.filter(money)].slice(0, max);
}

// What the number counts, from the project's own words: the description's
// first sentence, with the unit in front unless it is already there.
export function figureLabel(unit: string | null, description: string): string {
  const first = description.trim().split(/(?<=[.!?])\s+(?=\p{Lu})/u)[0].replace(/\.$/, "");
  const u = unit?.trim();
  if (!u) return first;
  if (!first) return u;
  return first.toLowerCase().includes(u.toLowerCase()) ? first : `${u}, ${first.charAt(0).toLowerCase()}${first.slice(1)}`;
}
