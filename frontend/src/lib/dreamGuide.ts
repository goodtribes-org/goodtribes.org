import type { ProjectAmbition, TeamMode } from "@prisma/client";
import type { DreamArea } from "@/lib/dreamConversation";
import { isFounderVetoMode, type FounderVetoMode } from "@/lib/founderVetoRules";

// Drömguiden (#214): the start of every new project, with fixed questions
// instead of Drömsamtalet's AI chat. Five of Drömsamtalet's six areas are a
// question each; the sixth (conditions) is buttons. Shared by the guide
// (client) and createProjectFromGuide (server), so the two can't drift.

export const GUIDE_AREAS = ["dream", "problem", "why_you", "idea", "people"] as const satisfies readonly DreamArea[];
export type GuideArea = (typeof GUIDE_AREAS)[number];

export const MAX_ANSWER_LENGTH = 2000;
export const MAX_NAME_LENGTH = 120;

// Button values → the Project fields Drömsamtalet's summary also fills.
export const WEEKLY_HOURS = { low: 2, mid: 6, high: 10 } as const;
export const TEAM_MODES = ["SOLO", "SMALL", "TEAM"] as const satisfies readonly TeamMode[];
export const AMBITIONS = ["HOBBY", "VENTURE"] as const satisfies readonly ProjectAmbition[];
export type WeeklyHoursKey = keyof typeof WEEKLY_HOURS;

export type GuideConditions = {
  time?: WeeklyHoursKey;
  team?: (typeof TEAM_MODES)[number];
  ambition?: (typeof AMBITIONS)[number];
};

export type GuideInput = {
  answers: Partial<Record<GuideArea, string>>;
  // The follow-up shown on a vague answer, and what was answered to it.
  followUps: Partial<Record<GuideArea, { question: string; answer: string }>>;
  unknown: GuideArea[];
  conditions: GuideConditions;
  name: string;
  withAi: boolean;
  // "Någon annan får driva det" (#234): the answers become an Idea instead
  // of a project.
  share?: boolean;
  // Beslut 8: open a micro task anyone can take (lib/microTask.ts). On
  // unless the founder unticks it.
  microTask: boolean;
  // "Dela en idé till utmaningen" (#228): a shared idea answers this
  // challenge (slug). Checked again on the server when the idea is created.
  challengeSlug?: string;
  // "Dela en idé till utlysningen" (#344): a shared idea is for this funding
  // call (slug). Checked again on the server when the idea is created.
  callSlug?: string;
  // Förebild (#481): start from this published project's shape (slug).
  // Checked again on the server when the project is made.
  modelSlug?: string;
  // #269: the person's own name, asked on the summary when their account has
  // none yet (a login through the guide never asks). Saved only if the
  // account still has no name; never overwrites one.
  founderName?: string;
  // Grundarens veto (#917): chosen on the summary; the default applies if not.
  founderVeto?: FounderVetoMode;
};

export const MAX_FOUNDER_NAME_LENGTH = 60;

// Short or sweeping answers get a follow-up ("alla", "världen" — the same
// signal Drömsamtalet's prompt follows up on).
// Whole words only: "IT-folk" or "allas" isn't sweeping. Letter-aware, since
// \b treats å/ä/ö as word breaks.
const SWEEPING = /(?<![\p{L}-])(alla|världen|människor|folk|samhället|många|everyone|everybody|world|people|society)(?![\p{L}-])/iu;
// A sweeping word only counts in a short answer: "Jag känner folk i
// Hembygdsföreningen …" in a long, concrete answer isn't vague.
const SWEEPING_MAX_LENGTH = 100;
export function isVagueAnswer(answer: string): boolean {
  const a = answer.trim();
  return a.length > 0 && (a.length < 40 || (a.length < SWEEPING_MAX_LENGTH && SWEEPING.test(a)));
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isArea = (v: unknown): v is GuideArea => typeof v === "string" && (GUIDE_AREAS as readonly string[]).includes(v);

// The input comes from the browser (and from localStorage across the login
// round trip), so it is rebuilt field by field, never trusted as is.
export function parseGuideInput(raw: unknown): GuideInput {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const answersRaw = (r.answers && typeof r.answers === "object" ? r.answers : {}) as Record<string, unknown>;
  const followRaw = (r.followUps && typeof r.followUps === "object" ? r.followUps : {}) as Record<string, unknown>;
  const condRaw = (r.conditions && typeof r.conditions === "object" ? r.conditions : {}) as Record<string, unknown>;
  const unknown = Array.isArray(r.unknown) ? [...new Set(r.unknown.filter(isArea))] : [];

  const answers: GuideInput["answers"] = {};
  const followUps: GuideInput["followUps"] = {};
  for (const area of GUIDE_AREAS) {
    if (unknown.includes(area)) continue;
    const answer = str(answersRaw[area], MAX_ANSWER_LENGTH);
    if (answer) answers[area] = answer;
    const f = followRaw[area] as Record<string, unknown> | undefined;
    const fq = str(f?.question, 300);
    const fa = str(f?.answer, MAX_ANSWER_LENGTH);
    if (answer && fq && fa) followUps[area] = { question: fq, answer: fa };
  }
  const time = condRaw.time;
  return {
    answers,
    followUps,
    unknown,
    conditions: {
      time: typeof time === "string" && time in WEEKLY_HOURS ? (time as WeeklyHoursKey) : undefined,
      team: TEAM_MODES.find((t) => t === condRaw.team),
      ambition: AMBITIONS.find((a) => a === condRaw.ambition),
    },
    name: str(r.name, MAX_NAME_LENGTH),
    withAi: r.withAi !== false,
    share: r.share === true,
    microTask: r.microTask !== false,
    challengeSlug: str(r.challengeSlug, 120) || undefined,
    callSlug: str(r.callSlug, 120) || undefined,
    modelSlug: str(r.modelSlug, 120) || undefined,
    founderName: str(r.founderName, MAX_FOUNDER_NAME_LENGTH).replace(/\s+/g, " ") || undefined,
    founderVeto: isFounderVetoMode(r.founderVeto) ? r.founderVeto : undefined,
  };
}

// Without AI the dream itself names the project until the founder picks a
// name: the whole of it when it's short, otherwise up to where a sentence or
// clause ends ("…promenera med varje vecka", not "…med varje"), and only
// without such a place at a word boundary.
const TITLE_MAX = 70;
const TITLE_MIN = 15;
export function fallbackTitle(input: GuideInput): string {
  if (input.name) return input.name;
  const source = input.answers.dream ?? input.answers.idea ?? input.answers.problem ?? "";
  const text = source.replace(/\s+/g, " ").trim();
  let title = text;
  if (text.length > TITLE_MAX) {
    const breaks = [...text.matchAll(/[.,;:!?](?=\s)|\s(?=(?:så att|för att|eftersom|so that|because)\s)/g)]
      .map((m) => m.index)
      .filter((i) => i >= TITLE_MIN && i <= TITLE_MAX);
    const words = text.slice(0, TITLE_MAX + 1);
    title = text.slice(0, breaks.length > 0 ? breaks[breaks.length - 1] : words.lastIndexOf(" ") > 0 ? words.lastIndexOf(" ") : TITLE_MAX);
  }
  return title.replace(/[.,;:!?]+$/, "") || "Mitt projekt";
}

// L2 (#760): the guide uses the same boxes as Resan, so nothing has to be
// rewritten or translated by AI. Without AI, each answer goes word for word
// into its Social Lean Canvas block (a follow-up answer with it). "Varför du"
// has no block of its own and stays in the description. A "Vet inte än"
// answer leaves its block empty.
export const GUIDE_CANVAS_FIELD = {
  dream: "purpose",
  problem: "jobsToBeDone",
  idea: "solution",
  people: "customerSegments",
} as const satisfies Partial<Record<GuideArea, string>>;

export type GuideCanvasField = (typeof GUIDE_CANVAS_FIELD)[keyof typeof GUIDE_CANVAS_FIELD];

export function guideCanvasValues(input: Pick<GuideInput, "answers" | "followUps" | "unknown">): Partial<Record<GuideCanvasField, string>> {
  const out: Partial<Record<GuideCanvasField, string>> = {};
  for (const [area, field] of Object.entries(GUIDE_CANVAS_FIELD) as [keyof typeof GUIDE_CANVAS_FIELD, GuideCanvasField][]) {
    if (input.unknown.includes(area)) continue;
    const answer = input.answers[area]?.trim();
    if (!answer) continue;
    const followUp = input.followUps[area]?.answer?.trim();
    out[field] = followUp ? `${answer}\n\n${followUp}` : answer;
  }
  return out;
}
