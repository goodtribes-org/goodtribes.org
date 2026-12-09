import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { newFormSlug, parseQuestions, type FormAnswers, type FormQuestion } from "@/lib/projectForms";
import { parseGuideQuestions, readVerdicts, type AnswerRow } from "@/lib/interviewFormRules";

// The Dream phase's interviews (#616) in one place. Two kinds of rows count as
// an interview: the older log (InterviewLogEntry, one summary per interview)
// and the answers to the project's interview form (Formulär #477 with
// isInterview): via its link, an email invitation or a direct interview.
// Counts, the gate and the synthesis read both through here.

export const INTERVIEW_GUIDE_SLUG = "intervjuguide";

/** How many interviews the project has, log and form answers together. */
export async function interviewCount(projectId: string, slug: string): Promise<number> {
  const [logged, answered] = await Promise.all([
    prisma.interviewLogEntry.count({ where: { projectSlug: slug } }),
    prisma.projectFormResponse.count({ where: { form: { projectId, isInterview: true } } }),
  ]);
  return logged + answered;
}

/** The project's interview form, the newest if there were ever several. */
export async function getInterviewForm(projectId: string) {
  return prisma.projectForm.findFirst({
    where: { projectId, isInterview: true },
    orderBy: { createdAt: "desc" },
    select: { id: true, slug: true, title: true, intro: true, questions: true, closedAt: true },
  });
}

/** The questions to start a form from: the guide's, or none. */
export async function guideQuestions(slug: string): Promise<FormQuestion[]> {
  const guide = await prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: slug, slug: INTERVIEW_GUIDE_SLUG } }, select: { content: true } });
  return parseGuideQuestions(guide?.content);
}

/**
 * The interview form, made from the guide when there is none. `open` decides
 * only for a new form: a direct interview makes it closed, so no public link
 * works until a lead chooses to share it.
 */
export async function ensureInterviewForm(
  project: { id: string; slug: string },
  userId: string,
  text: { title: string; intro: string },
  open: boolean,
) {
  const existing = await getInterviewForm(project.id);
  if (existing) return { form: existing, created: false };
  const questions = await guideQuestions(project.slug);
  if (questions.length === 0) return null;
  const form = await prisma.projectForm.create({
    data: {
      projectId: project.id,
      slug: newFormSlug(),
      title: text.title,
      intro: text.intro,
      questions,
      isInterview: true,
      askContact: true,
      closedAt: open ? null : new Date(),
      createdById: userId,
    },
    select: { id: true, slug: true, title: true, intro: true, questions: true, closedAt: true },
  });
  return { form, created: true };
}

/** The answers to the interview form, newest first, for the team's view. */
export async function interviewAnswers(projectId: string): Promise<{ questions: FormQuestion[]; rows: AnswerRow[] }> {
  const form = await getInterviewForm(projectId);
  if (!form) return { questions: [], rows: [] };
  const responses = await prisma.projectFormResponse.findMany({
    where: { form: { projectId, isInterview: true } },
    orderBy: { createdAt: "desc" },
    select: { id: true, source: true, name: true, createdAt: true, answers: true, verdicts: true },
  });
  return {
    questions: parseQuestions(form.questions),
    rows: responses.map((r) => ({
      id: r.id,
      source: r.source,
      label: r.name,
      createdAt: r.createdAt,
      answers: (r.answers ?? {}) as FormAnswers,
      verdicts: readVerdicts(r.verdicts),
    })),
  };
}

const VERDICT_TEXT = { CONFIRMED: "stämde", REFUTED: "stämde inte", UNCLEAR: "oklart" } as const;

/**
 * The form answers as lines for the interview synthesis, each with its id so
 * the synthesis can point back to it, like the log's rows. Answers are what
 * people wrote; the caller wraps them as untrusted content.
 */
export async function interviewAnswerLines(projectId: string): Promise<{ id: string; line: string }[]> {
  const { questions, rows } = await interviewAnswers(projectId);
  const byId = new Map(questions.map((q) => [q.id, q]));
  return [...rows].reverse().map((r) => {
    const who = r.source === "DIRECT" ? `direktintervju${r.label ? ` med ${r.label}` : ""}` : `svar via ${r.source === "EMAIL" ? "mejlinbjudan" : "länk"}`;
    const parts = Object.entries(r.answers).map(([qid, a]) => {
      const q = byId.get(qid);
      const text = Array.isArray(a) ? a.join(", ") : a;
      return `${q?.label ?? qid}${q?.tests ? ` (prövar: ${q.tests})` : ""}: ${text}`;
    });
    for (const [qid, v] of Object.entries(r.verdicts)) {
      const q = byId.get(qid);
      if (q?.tests) parts.push(`intervjuaren bedömde att "${q.tests}" ${VERDICT_TEXT[v]}`);
    }
    return { id: r.id, line: `${who} (${r.createdAt.toISOString().slice(0, 10)}) — ${parts.join(" — ")}` };
  });
}

/** A secret for the person's own "remove my answer" link, and its hash. */
export function newDeleteToken(): { token: string; hash: string } {
  const token = randomBytes(18).toString("base64url");
  return { token, hash: hashDeleteToken(token) };
}

export function hashDeleteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
