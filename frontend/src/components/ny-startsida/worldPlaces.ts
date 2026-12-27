import { normalizeCountryName } from "@/lib/geo";

// The map at Skala (#1020). A place is lit only when something real is there;
// every other one says that you can be the first. Points on the 800 × 400 map
// in /img/home/varldskarta.svg (Natural Earth, Equal Earth projection).
export const REGIONS = {
  europe: [409, 51],
  northAmerica: [168, 100],
  southAmerica: [255, 261],
  africa: [460, 223],
  asia: [552, 153],
  oceania: [678, 302],
} as const;
export type Region = keyof typeof REGIONS;
export const REGION_KEYS = Object.keys(REGIONS) as Region[];
export type Place = { href: string; title: string; kind: "organisation" | "project" };

const ELSEWHERE: Record<string, Region> = {
  "United States of America": "northAmerica", Canada: "northAmerica", Mexico: "northAmerica",
  Brazil: "southAmerica",
  Kenya: "africa", Nigeria: "africa", "South Africa": "africa",
  India: "asia", Japan: "asia", China: "asia",
  Australia: "oceania",
};

/** Which point a country belongs to; null when it isn't known. */
export function regionOf(country: string | null | undefined): Region | null {
  const name = normalizeCountryName(country);
  return name ? (ELSEWHERE[name] ?? "europe") : null;
}
