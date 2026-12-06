// Möten (#483): the pure rules, importable from client components too.
// lib/meetings.ts has the database and the coach's call.

import { CATEGORY_ORDER } from "@/lib/kanbanCategories";

export const MAX_MEETING_TITLE = 150;
export const MAX_NOTES = 20_000;
export const MAX_ITEM_TITLE = 200;
export const MAX_ITEM_DETAIL = 2_000;
export const MAX_DECISION_SUGGESTIONS = 8;
export const MAX_CARD_SUGGESTIONS = 12;
// A quote shorter than this proves nothing ("ja", "ok").
const MIN_QUOTE = 8;

export type MeetingItemKindValue = "DECISION" | "CARD";

export type MeetingSuggestion = {
  kind: MeetingItemKindValue;
  title: string;
  detail: string | null;
  category: string | null;
  quote: string;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// For comparing text: case, whitespace, quote marks and dashes don't matter.
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’‚‛`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/[…]/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

// A suggestion must rest on words that are really in the notes, so the
// coach can't slip in a decision nobody took. Leading/trailing ellipses and
// quote marks around the quote are ignored.
export function quoteIsInNotes(quote: string, notes: string): boolean {
  const q = normalizeText(quote).replace(/^[."'\s-]+|[."'\s-]+$/g, "");
  return q.length >= MIN_QUOTE && normalizeText(notes).includes(q);
}

export function validCardCategory(c: unknown): string | null {
  return typeof c === "string" && CATEGORY_ORDER.includes(c) ? c : null;
}

// The model's answer, rebuilt field by field. Drops what has no title, rests
// on no real quote, or is already there (in this meeting, as a decision in
// the timeline or as an open card), and caps each kind.
export function coerceMeetingSuggestions(
  raw: unknown,
  notes: string,
  existing: { decisions: string[]; cards: string[] },
): MeetingSuggestion[] {
  const o = (raw ?? {}) as { decisions?: unknown; cards?: unknown };
  const seen = {
    DECISION: new Set(existing.decisions.map(normalizeText)),
    CARD: new Set(existing.cards.map(normalizeText)),
  };
  const take = (list: unknown, kind: MeetingItemKindValue, max: number): MeetingSuggestion[] => {
    if (!Array.isArray(list)) return [];
    const out: MeetingSuggestion[] = [];
    for (const item of list) {
      const r = (item ?? {}) as Record<string, unknown>;
      const title = str(r.title, MAX_ITEM_TITLE);
      const quote = str(r.quote, 500);
      if (!title || !quoteIsInNotes(quote, notes)) continue;
      const key = normalizeText(title);
      if (seen[kind].has(key)) continue;
      seen[kind].add(key);
      out.push({
        kind,
        title,
        detail: str(r.detail, MAX_ITEM_DETAIL) || null,
        category: kind === "CARD" ? validCardCategory(r.category) ?? "strategi" : null,
        quote,
      });
      if (out.length >= max) break;
    }
    return out;
  };
  return [...take(o.decisions, "DECISION", MAX_DECISION_SUGGESTIONS), ...take(o.cards, "CARD", MAX_CARD_SUGGESTIONS)];
}

// "2026-12-06" → a Date at UTC midnight (the column is a plain date), or null.
export function parseMeetingDate(v: unknown): Date | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}
