import type { GivenDreamHideReason, GivenDreamStatus } from "@prisma/client";
import { MAX_ANSWER_LENGTH, fallbackTitle } from "@/lib/dreamGuide";

// Bortgivna drömmar (Niklas 2026-12-25), the pure part.

export const MAX_THOUGHT = 2000;
export const HIDE_REASONS = ["POINTS_OUT", "HARMFUL", "UNCLEAR", "OTHER"] as const satisfies readonly GivenDreamHideReason[];
export const isHideReason = (v: unknown): v is GivenDreamHideReason => HIDE_REASONS.some((r) => r === v);

export const givenDreamHref = (id: string) => `/ideas/given/${id}`;

/** Rebuilt here: it comes from the browser. Line breaks are kept, not empty stretches. */
export function cleanText(raw: unknown, max = MAX_ANSWER_LENGTH): string {
  return typeof raw === "string" ? raw.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";
}

/** The name of a project started from the dream, until its owner picks one. */
export const dreamTitle = (text: string) => fallbackTitle({ answers: { dream: text }, name: "" } as Parameters<typeof fallbackTitle>[0]);

// What makes a dream worth a second look. It only says so to the one who
// reads, and decides nothing: people's names can't be told for certain.
const CONTACT = /[\w.+-]+@[\w-]+\.\w+|https?:\/\/|www\.|(?:\+|\b0)\d[\d\s-]{6,}\d/i;
const ADDRESS = /\p{L}+(?:gatan|vägen|gränd|torget|stigen|allén|backen)\s+\d+|\b(?:street|road|avenue)\b\s*\d*|\d+\s+\p{L}+\s+(?:street|road|avenue)\b/iu;
// Two capitalised words in a row that don't begin a sentence: "Karin Ek".
const NAME = /(?<![.!?]\s|^)(?<=\s)\p{Lu}\p{Ll}+\s\p{Lu}\p{Ll}+/mu;
const AT_SOMEONE = /\b(?:min|vår|mitt|my|our)\s+(?:chef|granne|lärare|ex|exman|exfru|kollega|boss|neighbou?r|teacher|colleague)(?![\p{L}])/iu;
export type Look = "contact" | "address" | "name" | "person";
export function lookTwice(text: string): Look[] {
  return ([["contact", CONTACT], ["address", ADDRESS], ["name", NAME], ["person", AT_SOMEONE]] as const).filter(([, r]) => r.test(text)).map(([k]) => k);
}

type Dated = { id: string; at: Date };
/** Two lists as one, the newest first, and the part of it a page shows. */
export function mixed<A extends Dated, B extends Dated>(a: A[], b: B[], skip: number, take: number): { kind: "open" | "given"; id: string }[] {
  return [...a.map((x) => ({ kind: "open" as const, id: x.id, at: x.at })), ...b.map((x) => ({ kind: "given" as const, id: x.id, at: x.at }))]
    .sort((x, y) => y.at.getTime() - x.at.getTime() || x.id.localeCompare(y.id))
    .slice(skip, skip + take)
    .map(({ kind, id }) => ({ kind, id }));
}

export type AdminDream = { id: string; text: string; original: string | null; status: GivenDreamStatus; hideReason: GivenDreamHideReason | null; createdAt: string; projects: number };
