import { quoteIsInNotes } from "@/lib/meetingRules";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";

// Bakgrundsagenterna (steg 14b, #526): when they speak up, as pure rules
// (no database, no model), so they can be unit-tested. lib/projectAgents.ts
// runs them. An agent only suggests: every suggestion waits on the
// workspace until a person approves or removes it.

const DAY = 24 * 60 * 60 * 1000;

/** A job runs at most once per this many hours per project. */
export const AGENT_RUN_EVERY_HOURS = 24;
/** A project with no activity for this long is "still". */
export const STILL_PROJECT_DAYS = 14;
/** A card in progress untouched for this long may be stuck. */
export const STUCK_CARD_DAYS = 14;
export const MAX_STUCK_CARD_SUGGESTIONS = 3;
/** A summary needs this many new posts in the project's channels… */
export const SUMMARY_MIN_MESSAGES = 15;
/** …and at least this long since the last one. */
export const SUMMARY_MIN_DAYS = 3;
export const SUMMARY_MAX_POINTS = 6;
/** Card suggestions are offered again at most this often. */
export const NEXT_CARDS_MIN_DAYS = 7;
export const MAX_NEXT_CARD_SUGGESTIONS = 3;

const daysSince = (d: Date, now: Date) => (now.getTime() - d.getTime()) / DAY;

/** The project has been still for two weeks: nothing posted, moved or logged. */
export function isProjectStill(lastActivity: Date | null, createdAt: Date, now: Date): boolean {
  return daysSince(lastActivity ?? createdAt, now) >= STILL_PROJECT_DAYS;
}

export type CardForStuck = { id: string; column: string; updatedAt: Date; needsHelpAt: Date | null };

/**
 * Cards in progress nobody has touched for two weeks and nobody has marked.
 * `suggestedAt` holds when each card was last suggested: a card is only
 * suggested again if it has changed since (a removed suggestion stays away).
 */
export function stuckCards(cards: CardForStuck[], suggestedAt: Map<string, Date>, openSuggestions: number, now: Date): string[] {
  const room = Math.max(0, MAX_STUCK_CARD_SUGGESTIONS - openSuggestions);
  return cards
    .filter((c) => c.column === "DOING" && !c.needsHelpAt && daysSince(c.updatedAt, now) >= STUCK_CARD_DAYS)
    .filter((c) => {
      const at = suggestedAt.get(c.id);
      return !at || at < c.updatedAt;
    })
    .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
    .slice(0, room)
    .map((c) => c.id);
}

/** Enough new talk, and long enough since the last summary. */
export function summaryDue(newMessages: number, lastSummaryAt: Date | null, now: Date): boolean {
  if (newMessages < SUMMARY_MIN_MESSAGES) return false;
  return !lastSummaryAt || daysSince(lastSummaryAt, now) >= SUMMARY_MIN_DAYS;
}

/** No open work in the phase the project is in, and no recent card suggestion. */
export function nextCardsDue(openCardsInPhase: number, openSteps: number, lastSuggestedAt: Date | null, now: Date): boolean {
  if (openCardsInPhase > 0 || openSteps === 0) return false;
  return !lastSuggestedAt || daysSince(lastSuggestedAt, now) >= NEXT_CARDS_MIN_DAYS;
}

export type SummaryPoint = { text: string; quote: string };

/** The model's summary, keeping only points that quote the posts word for word. */
export function coerceSummary(input: unknown, posts: string): SummaryPoint[] {
  const raw = (input as { points?: unknown })?.points;
  if (!Array.isArray(raw)) return [];
  const out: SummaryPoint[] = [];
  for (const p of raw) {
    const text = typeof p?.text === "string" ? p.text.trim().slice(0, 300) : "";
    const quote = typeof p?.quote === "string" ? p.quote.trim() : "";
    if (!text || !quote || !quoteIsInNotes(quote, posts)) continue;
    out.push({ text, quote: quote.slice(0, 300) });
    if (out.length >= SUMMARY_MAX_POINTS) break;
  }
  return out;
}

export type NextCard = { title: string; detail: string | null; stepKey: string; category: string };

/** The agent picks the board category (#533); anything unknown falls back to "strategi". */
export const FALLBACK_CARD_CATEGORY = "strategi";

/** The model's card suggestions: only open steps of the phase, nothing already on the board. */
export function coerceNextCards(input: unknown, openSteps: string[], existingTitles: string[]): NextCard[] {
  const raw = (input as { cards?: unknown })?.cards;
  if (!Array.isArray(raw)) return [];
  const seen = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const out: NextCard[] = [];
  for (const c of raw) {
    const title = typeof c?.title === "string" ? c.title.trim().slice(0, 120) : "";
    const stepKey = typeof c?.stepKey === "string" ? c.stepKey : "";
    if (!title || !openSteps.includes(stepKey) || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    const detail = typeof c?.detail === "string" && c.detail.trim() ? c.detail.trim().slice(0, 600) : null;
    const category = typeof c?.category === "string" && CATEGORY_ORDER.includes(c.category) ? c.category : FALLBACK_CARD_CATEGORY;
    out.push({ title, detail, stepKey, category });
    if (out.length >= MAX_NEXT_CARD_SUGGESTIONS) break;
  }
  return out;
}
