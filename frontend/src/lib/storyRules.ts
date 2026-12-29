import type { StoryPartKind } from "@prisma/client";

// Hjälpen att berätta (#968, Niklas 2026-12-23): one question at a time, asked
// when something has happened, and the answer is the next part of the
// project's story. Pure rules, no database and no AI: which question, how long
// an answer may be, which colours a page can have.

export const STORY_KINDS = ["DREAM", "WHY", "MEETING", "SETBACK", "JOINED", "RESULT"] as const satisfies readonly StoryPartKind[];
export const isStoryKind = (v: unknown): v is StoryPartKind => typeof v === "string" && (STORY_KINDS as readonly string[]).includes(v);

/** The dream and why are said once; the rest can happen many times. */
export const SAID_ONCE: readonly StoryPartKind[] = ["DREAM", "WHY"];

export const MAX_STORY_TEXT = 800;
/** Where the project is going (Project.vision), at the end of its first page. */
export const MAX_VISION = 600;
export const MAX_STORY_HEADING = 80;

const DAY = 86_400_000;
/** At most one question a week, whether it was answered or put aside. */
export const ASK_PAUSE_MS = 7 * DAY;
/** Something older than this isn't news any more. */
export const FRESH_MS = 30 * DAY;

// White text is readable on every one (checked in __tests__/storyRules.test.ts).
export const STORY_COLORS = { lingon: "#B3262E", dusk: "#4B3F8F", sea: "#0F5C86", moss: "#3B6B34", clay: "#99501B" } as const;
export type StoryColor = keyof typeof STORY_COLORS;
export const isStoryColor = (v: unknown): v is StoryColor => typeof v === "string" && Object.hasOwn(STORY_COLORS, v);

export function checkStoryText(raw: unknown): { ok: true; text: string } | { ok: false; error: "empty" | "tooLong" } {
  const text = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  if (!text) return { ok: false, error: "empty" };
  return text.length > MAX_STORY_TEXT ? { ok: false, error: "tooLong" } : { ok: true, text };
}

export function cleanHeading(raw: unknown): string | null {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, MAX_STORY_HEADING) || null : null;
}

export type StoryMoment = {
  now: Date;
  /** Nobody is asked before this. */
  askAfter: Date | null;
  /** The person looking: only a lead is asked for the dream and why. */
  isLead: boolean;
  hasDream: boolean;
  hasWhy: boolean;
  /** When the person looking joined; null for a founder, or when they already told why. */
  joinedAt: Date | null;
  interviewAt: Date | null;
  changedWayAt: Date | null;
  resultAt: Date | null;
  /** When the latest part of each kind was written. */
  last: Partial<Record<StoryPartKind, Date>>;
};

/** The question to ask on Hem right now, or null. */
export function pickStoryQuestion(m: StoryMoment): StoryPartKind | null {
  if (m.askAfter && m.askAfter > m.now) return null;
  const news = (kind: StoryPartKind, at: Date | null) =>
    !!at && m.now.getTime() - at.getTime() < FRESH_MS && (!m.last[kind] || m.last[kind] < at);
  // The dream and why are asked for unprompted only the first time ever
  // (askAfter is set by any answer or "Inte nu"); after that only news asks.
  if (m.isLead && !m.askAfter) {
    if (!m.hasDream) return "DREAM";
    if (!m.hasWhy) return "WHY";
  }
  if (m.joinedAt && m.now.getTime() - m.joinedAt.getTime() < FRESH_MS) return "JOINED";
  if (news("RESULT", m.resultAt)) return "RESULT";
  if (news("SETBACK", m.changedWayAt)) return "SETBACK";
  if (news("MEETING", m.interviewAt)) return "MEETING";
  return null;
}
