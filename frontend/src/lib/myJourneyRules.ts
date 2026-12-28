import type { ValueKey } from "@/components/ny-startsida/values";

// Min resa (Niklas 2026-12-25), the pure part. Two questions per value; each
// asks for something that has happened or is felt, never for an opinion about
// GoodTribes. The words are in messages (MyJourney.questions).
export const QUESTIONS = [
  { id: "arg", v: "do" }, { id: "pengar", v: "live" }, { id: "tiden", v: "feel" }, { id: "aldrig", v: "dream" },
  { id: "vem", v: "feel" }, { id: "tack", v: "do" }, { id: "vardag", v: "live" }, { id: "kunna", v: "dream" },
] as const satisfies readonly { id: string; v: ValueKey }[];
export type QuestionId = (typeof QUESTIONS)[number]["id"];
export const WISHES = ["LEARN", "EARN", "LIVE"] as const;
export type Wish = (typeof WISHES)[number];
export const MAX_WORDS = 2000;

export type EventKind = "card" | "started" | "joined";
export const EVENT_VALUE: Record<EventKind, ValueKey> = { card: "do", started: "dream", joined: "feel" };
/** `open`: everyone may see the project it happened in, so it may stand on one's own page. */
export type JourneyEvent = { key: string; kind: EventKind; title: string; project: { slug: string; title: string }; at: Date; open: boolean };
export type Note = { key: string; text: string | null; shown: boolean; createdAt: Date };
export type Entry = {
  key: string; v: ValueKey; at: string; words: string | null; shown: boolean;
  /** Not in public yet: it can't be shown, whatever was chosen earlier. */
  locked: boolean;
} & ({ question: QuestionId } | { kind: EventKind; title: string; project: { slug: string; title: string } });

export const questionOf = (key: string) => QUESTIONS.find((q) => key === `q:${q.id}`);
export const isEventKey = (key: string) => /^(card|started|joined):[\w-]+$/.test(key);

/** What happened and what was answered, the latest first. A note about something that is gone is left out. */
export function journey(events: JourneyEvent[], notes: Note[]): Entry[] {
  const note = new Map(notes.map((n) => [n.key, n]));
  const happened = events.map(({ open, at, ...e }): Entry => ({ ...e, v: EVENT_VALUE[e.kind], at: at.toISOString(), words: note.get(e.key)?.text ?? null, shown: open && !!note.get(e.key)?.shown, locked: !open }));
  const answered = notes.flatMap((n): Entry[] => {
    const q = questionOf(n.key);
    return q && n.text ? [{ key: n.key, question: q.id, v: q.v, at: n.createdAt.toISOString(), words: n.text, shown: n.shown, locked: false }] : [];
  });
  return [...happened, ...answered].sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key));
}
