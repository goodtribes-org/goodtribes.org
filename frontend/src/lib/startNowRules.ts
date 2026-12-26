// Private start (#1000): what a lead of a draft in the Dröm phase meets on Hem
// before the phase's own steps: the questions still open from the start, one
// at a time, then a person to show it to. Pure, tested in startNow.test.ts.
import type { StartArea, StartQuestion } from "@/lib/startQuestionRules";

export type OpenStartQuestion = Exclude<StartQuestion, { state: "answered" }>;
export type StartNow = { kind: "question"; question: OpenStartQuestion } | { kind: "invite" };

/** "Ta den senare" is kept as an ordinary Påminn senare row, only for the person who pressed it. */
export const startLaterKey = (projectId: string, what: StartArea | "invite") => `start:${projectId}_${what}`;

export function startNow(p: { projectId: string; questions: StartQuestion[]; later: ReadonlySet<string>; alone: boolean }): StartNow | null {
  const question = p.questions.find((q): q is OpenStartQuestion => q.state !== "answered" && !p.later.has(startLaterKey(p.projectId, q.area)));
  if (question) return { kind: "question", question };
  return p.alone && !p.later.has(startLaterKey(p.projectId, "invite")) ? { kind: "invite" } : null;
}
