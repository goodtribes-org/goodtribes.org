import { MAX_ANSWER_LENGTH, type GuideArea } from "@/lib/dreamGuide";

// Drömsamtalet (#984, Niklas "Ja, bygg" 2026-12-26): a project starts in a
// conversation instead of a form. Pure rules, shared by the page and the
// server action: what is asked when no Coach answers, what the person said,
// and when the conversation has to stop.

export const COACH_KINDS = ["ask", "unclear", "mirror", "save", "decline", "care", "crisis", "offtopic"] as const;
export type CoachKind = (typeof COACH_KINDS)[number];

/** What the conversation can end up knowing, kept under the guide's own areas (and so in the same canvas boxes). */
export const TALK_AREAS = ["dream", "people", "problem"] as const satisfies readonly GuideArea[];
export type TalkArea = (typeof TALK_AREAS)[number];
export type TalkKnown = Partial<Record<TalkArea, string>>;

/** The fixed questions. "more": what the dream would change, when it's only a word or two. */
export type FixedAsk = "dream" | "more" | "people" | "problem";
const FIXED: readonly string[] = ["dream", "more", "people", "problem"];

export type TalkMsg = {
  from: "coach" | "you";
  text: string;
  kind?: CoachKind;
  /** A fixed question. Once one is asked, the Coach isn't asked again. */
  ask?: FixedAsk;
  /** "Vet inte än" and "Det räcker så" are said with a button, so no text is ever guessed to mean it. */
  said?: "unknown" | "enough";
};

export const MAX_ASKS = 3;
export const MAX_TALK = 30;
const SHORT_DREAM = 20;

/** Rebuilt field by field: it comes from the browser. */
export function parseTalk(raw: unknown): TalkMsg[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-MAX_TALK).flatMap((m): TalkMsg[] => {
    if (!m || typeof m !== "object") return [];
    const { from, text, kind, ask, said } = m as Record<string, unknown>;
    if ((from !== "coach" && from !== "you") || typeof text !== "string" || !text.trim()) return [];
    return [{
      from,
      text: text.trim().slice(0, MAX_ANSWER_LENGTH),
      ...(from === "coach" && COACH_KINDS.some((k) => k === kind) ? { kind: kind as CoachKind } : {}),
      ...(from === "coach" && typeof ask === "string" && FIXED.includes(ask) ? { ask: ask as FixedAsk } : {}),
      ...(from === "you" && (said === "unknown" || said === "enough") ? { said } : {}),
    }];
  });
}

export const asksSoFar = (msgs: TalkMsg[]) => msgs.filter((m) => m.from === "coach" && (m.ask || m.kind === "ask" || m.kind === "care")).length;

/**
 * Someone who may be in danger themselves. Only plain first-person words, so
 * that a dream about preventing suicide is never stopped. Runs before
 * anything else, with or without the Coach, and in both languages.
 */
const CRISIS = [
  /\b(?:ta|tar|tog) (?:mitt (?:eget )?liv|livet av mig)(?![\p{L}])/iu,
  /\bjag (?:vill|orkar) (?:inte|ej) (?:leva|finnas)(?![\p{L}])/iu,
  /\bjag (?:vill|ska|tänker) (?:bara )?(?:dö|döda mig(?: själv)?|skada mig(?: själv)?)(?![\p{L}])/iu,
  /\b(?:kill(?:ing)? myself|end(?:ing)? my (?:own )?life|hurt(?:ing)? myself)\b/i,
  /\bi (?:just )?(?:want to die|don['’]?t want to (?:live|be alive))\b/i,
];
export const soundsLikeCrisis = (text: string) => CRISIS.some((r) => r.test(text));

/** What was said, when only fixed questions were asked: word for word, never interpreted. */
export function fixedAnswers(msgs: TalkMsg[]): TalkKnown {
  const said: Partial<Record<FixedAsk, string>> = {};
  let asked: FixedAsk | undefined = "dream";
  msgs.forEach((m, i) => {
    if (m.from === "coach") return void (asked = m.ask);
    // What made the conversation stop is never a part of the dream.
    if (!asked || m.said || msgs[i + 1]?.kind === "crisis") return;
    said[asked] = m.text;
  });
  const dream = [said.dream, said.more].filter(Boolean).join("\n").slice(0, MAX_ANSWER_LENGTH);
  return { ...(dream ? { dream } : {}), ...(said.people ? { people: said.people } : {}), ...(said.problem ? { problem: said.problem } : {}) };
}

/** The next fixed question, or null when there is enough to read back. */
export function nextFixedAsk(msgs: TalkMsg[]): FixedAsk | null {
  const { dream } = fixedAnswers(msgs);
  const last = msgs.at(-1);
  if (!dream) return last?.said === "enough" ? null : "dream";
  if (last?.said === "enough" || asksSoFar(msgs) >= MAX_ASKS) return null;
  const asked = (a: FixedAsk) => msgs.some((m) => m.ask === a);
  if (dream.length < SHORT_DREAM && !asked("more")) return "more";
  if (!asked("people")) return "people";
  if (!asked("problem")) return "problem";
  return null;
}

export type CoachAnswer = { kind: CoachKind; reply: string; known: TalkKnown };

/** The model's tool input, checked. Null when it can't be used: then the fixed questions take over. */
export function parseCoachAnswer(raw: unknown): CoachAnswer | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const kind = COACH_KINDS.find((k) => k === r.kind);
  const reply = str(r.reply, 800);
  if (!kind || !reply) return null;
  const dream = str(r.dream, 400);
  const people = str(r.who, 400);
  const problem = str(r.now, 600);
  return {
    // Nothing to read back without a dream.
    kind: kind === "mirror" && !dream ? "save" : kind,
    reply,
    known: { ...(dream ? { dream } : {}), ...(people ? { people } : {}), ...(problem ? { problem } : {}) },
  };
}
