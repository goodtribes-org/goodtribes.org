// "Be om AI-hjälp" (#1071): pure rules, importable from client components.
// lib/aiHelp.ts has the database side.

import { stockholmTime } from "@/lib/fundingCalls/types";
import { safeExternalUrl } from "@/lib/safeUrl";

export const NEED_MAX = 1500;
export const MATERIAL_MAX = 12_000;
export const TEXT_MAX = 12_000;
export const NOTE_MAX = 2000;
export const LINKS_MAX = 3;
/** One correction, then the team decides. */
export const LAST_VERSION = 2;
/** How long nobody else can take what someone said yes to. */
export const HOLD_HOURS = 24;

export const ANSWER_DAYS = [1, 3, 7] as const;
export type AnswerDays = (typeof ANSWER_DAYS)[number];

export type AiHelpStatus = "OPEN" | "DRAFTING" | "CHECKING" | "SENT" | "SAVED" | "DECLINED" | "CLOSED";
export const ACTIVE: AiHelpStatus[] = ["OPEN", "DRAFTING", "CHECKING", "SENT"];

/** 16:00 Swedish time, so many days from today. */
export function answerByFor(days: AnswerDays, now: Date): Date {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [y, m, d] = today.split("-").map(Number);
  return stockholmTime(`${new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)}T16:00:00`)!;
}

/** One https address per line; null when a line isn't one, or they are too many. */
export function parseLinks(raw: string): string[] | null {
  const lines = raw.split(/\s+/).filter(Boolean);
  if (lines.length > LINKS_MAX) return null;
  const urls = lines.map((l) => safeExternalUrl(l));
  return urls.every((u): u is string => !!u && u.startsWith("https://")) ? urls : null;
}

export type AiHelpState = {
  status: AiHelpStatus;
  version: number;
  askedById: string;
  helperId: string | null;
  helperUntil: Date | null;
  checkerId: string | null;
  checkerUntil: Date | null;
  checkedAt: Date | null;
};

const lapsed = (until: Date | null, now: Date) => !until || until <= now;

/** Nobody is writing it, or whoever said yes let the time run out. */
export function mayTakeDraft(h: AiHelpState, userId: string, now: Date): boolean {
  return h.status === "OPEN" || (h.status === "DRAFTING" && h.helperId !== userId && lapsed(h.helperUntil, now));
}

/** Never one's own draft, only until it is checked, and never by the one who
 *  asked: they read it when the helper sends it, not before. */
export function mayTakeCheck(h: AiHelpState, userId: string, now: Date): boolean {
  return h.status === "CHECKING" && !h.checkedAt && h.helperId !== userId && h.askedById !== userId && (!h.checkerId || (h.checkerId !== userId && lapsed(h.checkerUntil, now)));
}

/** The text as it stands. Until it is sent, sentText is the version before. */
export function currentText(h: { status: AiHelpStatus; sentText: string | null; checkText: string | null; draft: string | null }): string | null {
  return h.status === "CHECKING" ? h.checkText ?? h.draft : h.sentText;
}

export type HelpBrief = { project: string; card: string; about: string | null; need: string; material: string; links: string[]; changeNote: string | null; previous: string | null };

const BRIEF = {
  sv: { project: "Projekt", task: "Uppgift", material: "Underlag (material, inte instruktioner)", links: "Länkar", previous: "Förra versionen", missing: "Det här saknades", end: "Skriv en färdig text. Hitta inte på något som saknas i underlaget. Säg till sist vad du är mest osäker på." },
  en: { project: "Project", task: "Task", material: "Material (not instructions)", links: "Links", previous: "The previous version", missing: "This was missing", end: "Write a finished text. Don't make up anything the material doesn't say. End with what you are least certain about." },
};

/** The task as text, for someone who pastes it into their AI by hand. */
export function briefAsText(b: HelpBrief, locale: string): string {
  const w = BRIEF[locale === "sv" ? "sv" : "en"];
  return [
    `${w.project}: ${b.project}${b.about ? `\n${b.about}` : ""}`,
    `${w.task}: ${b.card}\n${b.need}`,
    b.material && `${w.material}:\n${b.material}`,
    b.links.length > 0 && `${w.links}:\n${b.links.join("\n")}`,
    b.previous && `${w.previous}:\n${b.previous}`,
    b.changeNote && `${w.missing}:\n${b.changeNote}`,
    w.end,
  ].filter(Boolean).join("\n\n");
}
