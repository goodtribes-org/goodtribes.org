// Formulär (#477): a project's simple form, answered by anyone at /f/<slug>.
// The pure rules (shape of questions, validating an answer, the spam rules),
// safe to import in client components. Database helpers: lib/projectForms.ts.

export const QUESTION_TYPES = ["text", "longtext", "choice", "multi"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export type FormQuestion = {
  id: string;
  label: string;
  type: QuestionType;
  options?: string[];
  required: boolean;
  // Interview forms (#616): the assumption the question tests. Shown to the
  // team and the interviewer, never on the public form (publicQuestions).
  tests?: string;
};

export type FormAnswers = Record<string, string | string[]>;

export const MAX_QUESTIONS = 30;
export const MAX_OPTIONS = 20;
export const MAX_LABEL = 300;
export const MAX_TITLE = 150;
export const MAX_INTRO = 2000;
export const MAX_SHORT_ANSWER = 300;
export const MAX_LONG_ANSWER = 4000;
export const MAX_NAME = 120;
export const MAX_EMAIL = 200;
// Personal data is kept this long, then erased (Niklas, 2026-12-06).
export const CONTACT_RETENTION_MONTHS = 12;
// Answers per IP address and form, like the public search's limit.
export const RESPONSES_PER_IP = 5;
export const RESPONSE_WINDOW_SECONDS = 60 * 60;

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Question ids only need to be unique within their form.
export function newQuestionId(): string {
  return Math.random().toString(36).slice(2, 10);
}

// Whatever was stored or sent, keep only well-formed questions. A choice
// question without at least two options becomes a short text question, so a
// form never shows a choice with nothing to choose.
export function parseQuestions(raw: unknown): FormQuestion[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: FormQuestion[] = [];
  for (const q of raw.slice(0, MAX_QUESTIONS)) {
    if (!q || typeof q !== "object") continue;
    const r = q as Record<string, unknown>;
    const label = clip(r.label, MAX_LABEL);
    if (!label) continue;
    let id = clip(r.id, 40);
    if (!id || seen.has(id)) id = newQuestionId();
    seen.add(id);
    let type: QuestionType = QUESTION_TYPES.includes(r.type as QuestionType) ? (r.type as QuestionType) : "text";
    let options: string[] | undefined;
    if (type === "choice" || type === "multi") {
      const opts = Array.isArray(r.options) ? r.options.map((o) => clip(o, MAX_LABEL)).filter(Boolean) : [];
      options = [...new Set(opts)].slice(0, MAX_OPTIONS);
      if (options.length < 2) {
        type = "text";
        options = undefined;
      }
    }
    const tests = clip(r.tests, MAX_LABEL);
    out.push({ id, label, type, ...(options ? { options } : {}), required: r.required === true, ...(tests ? { tests } : {}) });
  }
  return out;
}

// What the public form may see: an interview question's `tests` would steer
// the answer, so it never leaves the server.
export function publicQuestions(questions: FormQuestion[]): FormQuestion[] {
  return questions.map(({ tests: _tests, ...q }) => q);
}

// "No links in answers" (spam rule): web addresses, not every word with a dot.
export function containsLink(text: string): boolean {
  return /\b(?:https?:\/\/|www\.)\S/i.test(text);
}

export function isEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
}

export type AnswerError = { error: "required" | "link" | "invalid"; questionId?: string };

// Checks a submitted answer against the form's own questions: only known
// questions, only offered options, required ones answered, no links.
export function validateAnswers(questions: FormQuestion[], raw: Record<string, unknown>): { answers: FormAnswers } | AnswerError {
  const answers: FormAnswers = {};
  for (const q of questions) {
    const v = raw[q.id];
    if (q.type === "multi") {
      const picked = (Array.isArray(v) ? v : v == null ? [] : [v]).filter((x): x is string => typeof x === "string");
      if (picked.some((p) => !q.options?.includes(p))) return { error: "invalid", questionId: q.id };
      const unique = [...new Set(picked)];
      if (q.required && unique.length === 0) return { error: "required", questionId: q.id };
      if (unique.length) answers[q.id] = unique;
      continue;
    }
    const text = clip(v, q.type === "longtext" ? MAX_LONG_ANSWER : MAX_SHORT_ANSWER);
    if (q.type === "choice" && text && !q.options?.includes(text)) return { error: "invalid", questionId: q.id };
    if (q.required && !text) return { error: "required", questionId: q.id };
    if (text && containsLink(text)) return { error: "link", questionId: q.id };
    if (text) answers[q.id] = text;
  }
  return { answers };
}

export function isFormOpen(form: { closedAt: Date | null }): boolean {
  return form.closedAt === null;
}

// Answers with an e-mail address that no lead has handled yet: these are the
// ones that wait for someone to get in touch, so they go in the inbox.
export function openContactResponsesWhere(projectId: string) {
  return { form: { projectId }, email: { not: null }, handledAt: null };
}
