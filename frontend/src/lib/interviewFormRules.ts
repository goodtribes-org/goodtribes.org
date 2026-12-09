import { MAX_LABEL, MAX_LONG_ANSWER, MAX_QUESTIONS, MAX_NAME, type FormQuestion, type FormAnswers } from "@/lib/projectFormRules";

// Pure rules for the Dream phase's interviews (#616), built on Formulär
// (#477): the interview form is a ProjectForm with isInterview, its answers
// are ProjectFormResponses with a source (LINK / EMAIL / DIRECT). Safe in
// client components; unit-tested in interviewFormRules.test.ts.

export type InterviewVerdict = "CONFIRMED" | "REFUTED" | "UNCLEAR";
export const VERDICTS: InterviewVerdict[] = ["CONFIRMED", "REFUTED", "UNCLEAR"];
export const DIRECT_MODES = ["ON_SITE", "PHONE", "VIDEO"] as const;
export type DirectMode = (typeof DIRECT_MODES)[number];
export type InterviewSource = "LINK" | "EMAIL" | "DIRECT";

// Invitations by email: per send, and per project and day.
export const INVITES_PER_SEND = 20;
export const INVITES_PER_DAY = 50;
// The query string an invitation's link carries, so its answers say EMAIL.
export const EMAIL_VIA = "mejl";

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'", "&nbsp;": " " };
function plain(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|nbsp|#39|#x27);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The questions in an interview guide (the wiki page "intervjuguide"): every
 * item of its numbered lists, as the guide writes them — the question, then
 * `<br><em>Prövar: …</em>` naming the assumption it tests (lib/ideaFill.ts's
 * interviewGuideHtml, ide/InterviewTemplate.tsx). Anything that isn't a
 * numbered list (purpose, tips) is left out. Every question is a free-text
 * answer, none required: an interview is told in the person's own words.
 */
export function parseGuideQuestions(html: string | null | undefined): FormQuestion[] {
  if (!html) return [];
  const out: FormQuestion[] = [];
  for (const list of html.match(/<ol[^>]*>[\s\S]*?<\/ol>/gi) ?? []) {
    for (const item of list.match(/<li[^>]*>[\s\S]*?<\/li>/gi) ?? []) {
      const inner = item.replace(/^<li[^>]*>|<\/li>$/gi, "");
      const [first, ...rest] = inner.split(/<br\s*\/?>/i);
      const label = plain(first).slice(0, MAX_LABEL);
      if (!label) continue;
      const note = plain(rest.join(" "));
      const tests = note.includes(":") ? note.slice(note.indexOf(":") + 1).trim().slice(0, MAX_LABEL) : "";
      out.push({ id: `q${out.length + 1}`, label, type: "longtext", required: false, ...(tests ? { tests } : {}) });
      if (out.length >= MAX_QUESTIONS) return out;
    }
  }
  return out;
}

/** The source of a public answer: EMAIL when it came through an invitation. */
export function sourceFromVia(via: unknown): InterviewSource {
  return via === EMAIL_VIA ? "EMAIL" : "LINK";
}

/** A direct interview: the form's questions, with the interviewer's verdicts. */
export function checkDirect(
  questions: FormQuestion[],
  input: { label: unknown; mode: unknown; answers: Record<string, unknown>; verdicts?: Record<string, unknown> },
):
  | { ok: true; answers: FormAnswers; verdicts: Record<string, InterviewVerdict>; label: string; mode: DirectMode }
  | { ok: false; error: "label" | "empty" } {
  const label = typeof input.label === "string" ? input.label.trim().slice(0, MAX_NAME) : "";
  if (!label) return { ok: false, error: "label" };
  const mode = (DIRECT_MODES as readonly string[]).includes(String(input.mode)) ? (input.mode as DirectMode) : "ON_SITE";
  const answers: FormAnswers = {};
  const verdicts: Record<string, InterviewVerdict> = {};
  for (const q of questions) {
    const raw = input.answers?.[q.id];
    const answer = typeof raw === "string" ? raw.trim().slice(0, MAX_LONG_ANSWER) : "";
    if (answer) answers[q.id] = answer;
    const v = input.verdicts?.[q.id];
    if (q.tests && VERDICTS.includes(v as InterviewVerdict)) verdicts[q.id] = v as InterviewVerdict;
  }
  if (Object.keys(answers).length === 0 && Object.keys(verdicts).length === 0) return { ok: false, error: "empty" };
  return { ok: true, answers, verdicts, label, mode };
}

export function readVerdicts(json: unknown): Record<string, InterviewVerdict> {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  return Object.fromEntries(Object.entries(json as Record<string, unknown>).filter(([, v]) => VERDICTS.includes(v as InterviewVerdict))) as Record<string, InterviewVerdict>;
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

/** Addresses from the invite box: one per line (or comma), valid and unique. */
export function parseInviteEmails(text: string): { valid: string[]; invalid: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const part of text.split(/[\s,;]+/)) {
    const e = part.trim().toLowerCase();
    if (!e) continue;
    if (!EMAIL.test(e) || e.length > 254) invalid.push(part.trim());
    else if (!seen.has(e)) {
      seen.add(e);
      valid.push(e);
    }
  }
  return { valid, invalid };
}

/** How many of `wanted` may go out, given what was already sent today. */
export function invitesAllowed(wanted: number, sentToday: number): number {
  return Math.max(0, Math.min(wanted, INVITES_PER_SEND, INVITES_PER_DAY - sentToday));
}

export type AnswerRow = {
  id: string;
  source: InterviewSource;
  label: string | null;
  createdAt: Date;
  answers: FormAnswers;
  verdicts: Record<string, InterviewVerdict>;
};

/**
 * The answers grouped by question, questions that test an assumption first,
 * each with the answers given (and a direct interview's verdict). Nothing is
 * counted into a score: the team reads what people said.
 */
export function groupByQuestion(questions: FormQuestion[], rows: AnswerRow[]) {
  const ordered = [...questions.filter((q) => q.tests), ...questions.filter((q) => !q.tests)];
  return ordered.map((q) => ({
    question: q,
    answers: rows.flatMap((r) => {
      const a = r.answers[q.id];
      const text = Array.isArray(a) ? a.join(", ") : (a ?? "");
      const verdict = r.verdicts[q.id];
      return text || verdict ? [{ rowId: r.id, source: r.source, label: r.label, createdAt: r.createdAt, text, verdict }] : [];
    }),
    verdictCounts: VERDICTS.map((v) => ({ verdict: v, count: rows.filter((r) => r.verdicts[q.id] === v).length })).filter((c) => c.count > 0),
  }));
}
