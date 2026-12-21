import { promptStatus, type StatusInput } from "@/lib/fieldTestRules";
import { interviewCount as countInterviews } from "@/lib/interviews";
import type { PhaseGateOutcome, Prisma } from "@prisma/client";
import { evidenceSummary, uppstartStepsDone, UPPSTART_PAGE_STEPS, type Evidence } from "@/lib/mvp";
import { ETABLERA_STEPS, etableraStepsDone } from "@/lib/establish";
import { SKALA_STEPS, skalaStepsDone } from "@/lib/scaling";
import { LANSERING_STEPS, lanseringStepsDone, logEntries, MIN_PILOT_LOG_ENTRIES, outcomeCounts, parseCriteria, resultsFor, type OutcomeCounts } from "@/lib/pilot";
import { wrapUntrusted } from "@/lib/untrusted";
import { prisma } from "@/lib/prisma";
import { draftText, type DraftText } from "@/lib/aiLanguage";
import { getAiClientFor } from "@/lib/aiMode";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import { getFieldProvenance } from "@/lib/fieldProvenance";
import { parseOpenQuestions } from "@/lib/dreamConversation";
import { CANVAS_FIELD_KEYS, InsightError, latestInsight, type CritiqueContent, type SynthesisContent } from "@/lib/ideaInsights";
import { LEAN_CANVAS_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/fields";
import {
  ETABLERA_GATE_SYSTEM_PROMPT,
  ETABLERA_GATE_TOOL,
  LANSERING_GATE_SYSTEM_PROMPT,
  LANSERING_GATE_TOOL,
  PHASE_GATE_SYSTEM_PROMPT,
  PHASE_GATE_TOOL,
  SKALA_GATE_SYSTEM_PROMPT,
  SKALA_GATE_TOOL,
  UPPSTART_GATE_SYSTEM_PROMPT,
  UPPSTART_GATE_TOOL,
} from "@/lib/prompts/ideaInsights";
import { TASK_MODEL } from "@/lib/aiModels";

// ─── Gate criteria (Idé → Uppstart) ─────────────────────────────────────────

// What the Idé phase should have produced before moving on. The gate is a
// decision point, not a lock: unmet criteria are shown and recorded with
// the decision ("went ahead without interviews"), never enforced.
// #326 moved the value proposition and the impact model to Uppstart.
export const IDEA_GATE_CRITERIA = [
  "dream_defined",
  "ai_reviewed",
  "lean_canvas_created",
  "market_scan_partners",
  "target_audience_interviews",
] as const;
export type IdeaGateCriterion = (typeof IDEA_GATE_CRITERIA)[number];

export const MIN_INTERVIEWS = 3;

export type GateCriteria = { key: string; met: boolean }[];

export async function ideaGateCriteria(projectId: string, slug: string): Promise<{ criteria: GateCriteria; interviewCount: number }> {
  const [done, interviewCount, autoDone] = await Promise.all([
    prisma.initiativeChecklistItem.findMany({
      where: { projectId, completedAt: { not: null }, itemKey: { in: [...IDEA_GATE_CRITERIA] } },
      select: { itemKey: true },
    }),
    // The log and the interview form's answers together (#616).
    countInterviews(projectId, slug),
    // The impact model counts as done when its fields are filled, not by a click.
    getAutoDoneKeys(projectId, slug),
  ]);
  const doneKeys = new Set([...done.map((d) => d.itemKey), ...autoDone]);
  return {
    interviewCount,
    criteria: IDEA_GATE_CRITERIA.map((key) => ({
      key,
      // Interviews count by what's actually logged, not by a checkbox.
      met: key === "target_audience_interviews" ? interviewCount >= MIN_INTERVIEWS : doneKeys.has(key),
    })),
  };
}

export function missingCriteria(criteria: GateCriteria): string[] {
  return criteria.filter((c) => !c.met).map((c) => c.key);
}

// ─── Decision brief ─────────────────────────────────────────────────────────

export type GateRecommendation = "continue" | "adjust" | "pivot" | "pause";
export type GateBrief = {
  believed: string[];
  learned: string[];
  held: string[];
  fell: string[];
  recommendation: GateRecommendation;
  reasons: string[];
  nextFocus: string[];
  // Uppstart → Lansering only (empty at the Idé gate): sprint questions the
  // tests didn't answer, and proposed pilot success criteria.
  unanswered: string[];
  successCriteria: string[];
  // Lansering → Etablera only: a verdict per pilot success criterion.
  criteriaVerdicts: CriterionVerdict[];
};

export type CriterionVerdict = { criterion: string; verdict: "met" | "not_met" | "unclear"; evidence: string };

function criteriaVerdicts(v: unknown): CriterionVerdict[] {
  return (Array.isArray(v) ? v : [])
    .map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const verdict = o.verdict === "met" || o.verdict === "not_met" ? o.verdict : "unclear";
      return {
        criterion: typeof o.criterion === "string" ? o.criterion.trim() : "",
        verdict,
        evidence: typeof o.evidence === "string" ? o.evidence.trim() : "",
      } as CriterionVerdict;
    })
    .filter((c) => c.criterion)
    .slice(0, 6);
}

function list(v: unknown, max: number): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()).slice(0, max) : [];
}

// held/fell must be real canvas field keys, and a field can't both hold
// and fall; the recommendation defaults to "adjust" (the cautious one).
export function coerceGateBrief(raw: unknown): GateBrief {
  const o = (raw ?? {}) as Record<string, unknown>;
  const fell = [...new Set(list(o.fell, 26).filter((k) => CANVAS_FIELD_KEYS.includes(k)))];
  const held = [...new Set(list(o.held, 26).filter((k) => CANVAS_FIELD_KEYS.includes(k) && !fell.includes(k)))];
  const rec = o.recommendation;
  return {
    believed: list(o.believed, 4),
    learned: list(o.learned, 5),
    held,
    fell,
    recommendation: rec === "continue" || rec === "pivot" || rec === "pause" ? rec : "adjust",
    reasons: list(o.reasons, 4),
    nextFocus: list(o.next_focus, 3),
    unanswered: list(o.unanswered, 4),
    successCriteria: list(o.success_criteria, 4),
    criteriaVerdicts: criteriaVerdicts(o.criteria),
  };
}

// job: set when the admin API (#584) runs the brief as a background job; the
// call then counts as background work (no person's hourly limit) under the
// job's cap.
export async function runGateBrief(projectId: string, slug: string, userId: string | null, job?: { jobId: string }): Promise<GateBrief> {
  const gate = await getAiClientFor({
    task: "idea.gate-brief",
    ...(job ? { initiator: "BACKGROUND" as const, jobId: job.jobId } : { initiator: "USER" as const }),
    kind: "assist",
    userId,
    projectId,
    language: "project",
  });
  if (!gate.ok) throw new InsightError(gate.reason);

  const [project, lcProv, vpProv, imProv, synthesis, critique, { interviewCount }] = await Promise.all([
    prisma.project.findUnique({
      where: { id: projectId },
      select: { title: true, summary: true, leanCanvas: true, valueProposition: true, impactModel: true, dreamConversation: { select: { openQuestions: true } } },
    }),
    getFieldProvenance(projectId, "leanCanvas"),
    getFieldProvenance(projectId, "valueProposition"),
    getFieldProvenance(projectId, "impactModel"),
    latestInsight<SynthesisContent>(projectId, "INTERVIEW_SYNTHESIS"),
    latestInsight<CritiqueContent>(projectId, "CRITIQUE"),
    ideaGateCriteria(projectId, slug),
  ]);
  if (!project) throw new InsightError("not_found");

  const fieldLines = (entity: string, row: Record<string, unknown> | null, fields: readonly string[], prov: Record<string, StatusInput>) =>
    fields
      .filter((f) => typeof row?.[f] === "string" && (row[f] as string).trim())
      .map((f) => `${entity}.${f} [${promptStatus(row![f] as string, prov[f])}]: ${row![f]}`)
      .join("\n");

  const content = [
    `Projekt: ${project.title} — ${project.summary ?? ""}`,
    `Antal loggade intervjuer: ${interviewCount}`,
    `Canvasfält:\n${fieldLines("leanCanvas", project.leanCanvas as Record<string, unknown> | null, LEAN_CANVAS_FIELDS, lcProv)}\n${fieldLines("valueProposition", project.valueProposition as Record<string, unknown> | null, VALUE_PROPOSITION_FIELDS, vpProv)}\n${fieldLines("impactModel", project.impactModel as Record<string, unknown> | null, IMPACT_MODEL_FIELDS, imProv)}`,
    synthesis
      ? `Intervjusammanfattning (${synthesis.content.interviewCount} intervjuer):\nLärdomar: ${synthesis.content.learnings.join(" | ")}\nUtlåtanden: ${synthesis.content.verdicts.map((v) => `${v.field}=${v.verdict} (${v.reason})`).join(" | ")}`
      : "Ingen intervjusammanfattning finns.",
    critique ? `Kritikerns invändningar: ${critique.content.points.map((p) => p.text).join(" | ")}` : "",
    `Öppna frågor: ${parseOpenQuestions(project.dreamConversation?.openQuestions).join(" | ") || "inga"}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await gate.client.messages.create(
    {
      model: TASK_MODEL,
      max_tokens: 3000,
      system: PHASE_GATE_SYSTEM_PROMPT,
      tools: [PHASE_GATE_TOOL],
      tool_choice: { type: "tool", name: PHASE_GATE_TOOL.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
    },
    { timeout: 90_000, maxRetries: 1 },
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  const brief = coerceGateBrief(toolUse && toolUse.type === "tool_use" ? toolUse.input : null);
  if (!brief.reasons.length && !brief.learned.length) throw new InsightError("empty");
  await prisma.aiInsight.create({ data: { projectId, kind: "PHASE_GATE", content: brief as unknown as Prisma.InputJsonValue } });
  return brief;
}

// ─── What each decision does besides being recorded ─────────────────────────

// The cards an ADJUST / PIVOT decision creates: the assumptions that need
// testing (unclear) or reworking (contradicted), from the latest interview
// synthesis and brief. Pure so it can be unit tested.
export function cardsForDecision(
  outcome: PhaseGateOutcome,
  synthesis: SynthesisContent | null,
  brief: GateBrief | null,
  labelFor: (key: string) => string,
  t: DraftText = draftText("sv"),
): { title: string; description: string }[] {
  if (outcome === "ADJUST") {
    const unclear = synthesis?.verdicts.filter((v) => v.verdict === "unclear").map((v) => v.field) ?? [];
    if (unclear.length) {
      return [...new Set(unclear)].map((key) => ({
        title: `${t.cardTestAssumption}: ${labelFor(key)}`,
        description: t.cardTestAssumptionWhy,
      }));
    }
    // No interviews yet, so nothing is "unclear" — the brief's next focus is
    // then what the team adjusts for, or the board stays empty.
    return [...new Set((brief?.nextFocus ?? []).map((f) => f.trim()).filter(Boolean))].map((focus) => ({
      title: focus.length > 120 ? `${focus.slice(0, 117).trimEnd()}…` : focus,
      description: focus.length > 120 ? `${focus}\n\n${t.cardNextFocusWhy}` : t.cardNextFocusWhy,
    }));
  }
  if (outcome === "PIVOT") {
    const contradicted = [
      ...(synthesis?.verdicts.filter((v) => v.verdict === "refuted").map((v) => v.field) ?? []),
      ...(brief?.fell ?? []),
    ];
    return [...new Set(contradicted)].map((key) => ({
      title: `${t.cardRework}: ${labelFor(key)}`,
      description: t.cardReworkWhy,
    }));
  }
  return [];
}

// ─── Uppstart → Lansering ───────────────────────────────────────────────────

// Uppstart (#320): the four steps of lib/mvp.ts are the criteria, met by
// what the project actually has (or when someone ticked them). Like every
// gate it only shows and records — and it says how strong the evidence from
// the tests is, so a team going on on weak evidence knows it.
// The whole phase (#326): the value proposition and the impact model are done
// by their canvases' data (autoDoneKeys), the rest by uppstartStepsDone.
export const UPPSTART_GATE_CRITERIA = UPPSTART_PAGE_STEPS;

export async function uppstartGateCriteria(projectId: string, slug: string): Promise<{ criteria: GateCriteria; evidence: Evidence }> {
  const [done, plan, tests, evaluation, autoDone] = await Promise.all([
    prisma.initiativeChecklistItem.findMany({
      where: { projectId, completedAt: { not: null }, itemKey: { in: [...UPPSTART_GATE_CRITERIA] } },
      select: { itemKey: true },
    }),
    prisma.projectPlan.findUnique({ where: { projectSlug: slug }, select: { hypothesis: true, mvpType: true, mvpDescription: true, pilotWhere: true, pilotWho: true, pilotDuration: true } }),
    prisma.mvpTest.findMany({ where: { projectId }, select: { signal: true } }),
    prisma.pilotEvaluation.findUnique({ where: { projectSlug: slug }, select: { successCriteria: true } }),
    getAutoDoneKeys(projectId, slug),
  ]);
  const doneKeys = new Set([...done.map((d) => d.itemKey), ...autoDone]);
  const shown: Record<string, boolean> = uppstartStepsDone(plan, tests.length, evaluation?.successCriteria);
  return {
    evidence: evidenceSummary(tests.map((t) => t.signal)),
    criteria: UPPSTART_GATE_CRITERIA.map((key) => ({ key, met: doneKeys.has(key) || !!shown[key] })),
  };
}

export async function runUppstartGateBrief(projectId: string, slug: string, userId: string): Promise<GateBrief> {
  const gate = await getAiClientFor({ task: "uppstart.gate-brief", initiator: "USER", kind: "assist", userId, projectId, language: "project" });
  if (!gate.ok) throw new InsightError(gate.reason);

  const [project, lcProv, vpProv, plan, tests, evaluation] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true, summary: true, leanCanvas: true, valueProposition: true } }),
    getFieldProvenance(projectId, "leanCanvas"),
    getFieldProvenance(projectId, "valueProposition"),
    prisma.projectPlan.findUnique({ where: { projectSlug: slug } }),
    prisma.mvpTest.findMany({ where: { projectId }, orderBy: { createdAt: "asc" }, select: { who: true, happened: true, signal: true } }),
    prisma.pilotEvaluation.findUnique({ where: { projectSlug: slug }, select: { successCriteria: true } }),
  ]);
  if (!project) throw new InsightError("not_found");

  // The fields the smallest version tests: the solution side of both canvases.
  const SOLUTION_FIELDS = new Set(["solution", "uniqueValueProposition", "channels", "vpProducts", "vpRelievers", "vpCreators"]);
  const fieldLines = (entity: string, row: Record<string, unknown> | null, fields: readonly string[], prov: Record<string, StatusInput>) =>
    fields
      .filter((f) => SOLUTION_FIELDS.has(f) && typeof row?.[f] === "string" && (row[f] as string).trim())
      .map((f) => `${entity}.${f} [${promptStatus(row![f] as string, prov[f])}]: ${row![f]}`)
      .join("\n");
  const evidence = evidenceSummary(tests.map((t) => t.signal));
  const SIGNAL_TEXT: Record<string, string> = { LIKED: "tyckte det var bra", CONTINUE: "vill fortsätta / anmälde sig", HELPING: "hjälper till / tog med någon", PAID: "betalade / lovade att betala" };

  const content = [
    `Projekt: ${project.title} — ${project.summary ?? ""}`,
    plan?.hypothesis ? `Det teamet testar: ${plan.hypothesis}` : "Ingen hypotes formulerad.",
    plan?.mvpType ? `Minsta version (${plan.mvpType}): ${plan.mvpDescription ?? ""}` : "Ingen minsta version beskriven.",
    tests.length
      ? `Tester (${tests.length}; ${evidence.counts.PAID} betalade, ${evidence.counts.HELPING} hjälper till, ${evidence.counts.CONTINUE} vill fortsätta, ${evidence.counts.LIKED} bara positiva):\n${tests.map((t) => `- ${t.who}: ${SIGNAL_TEXT[t.signal]}${t.happened ? ` — ${t.happened}` : ""}`).join("\n")}`
      : "Inga tester gjorda.",
    plan?.learnings ? `Teamets lärdomar: ${plan.learnings}` : "",
    `Canvasens lösningsfält:\n${fieldLines("leanCanvas", project.leanCanvas as Record<string, unknown> | null, LEAN_CANVAS_FIELDS, lcProv)}\n${fieldLines("valueProposition", project.valueProposition as Record<string, unknown> | null, VALUE_PROPOSITION_FIELDS, vpProv)}`,
    plan?.pilotWhere || plan?.pilotWho || plan?.pilotDuration
      ? `Pilotplan: var ${plan?.pilotWhere ?? "—"}; för vem ${plan?.pilotWho ?? "—"}; hur länge ${plan?.pilotDuration ?? "—"}; team ${plan?.pilotTeam ?? "—"}; budget ${plan?.pilotBudget ?? "—"}`
      : "Ingen pilotplan.",
    evaluation?.successCriteria ? `Framgångskriterier för piloten: ${evaluation.successCriteria}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await gate.client.messages.create(
    {
      model: TASK_MODEL,
      max_tokens: 3000,
      system: UPPSTART_GATE_SYSTEM_PROMPT,
      tools: [UPPSTART_GATE_TOOL],
      tool_choice: { type: "tool", name: UPPSTART_GATE_TOOL.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
    },
    { timeout: 90_000, maxRetries: 1 },
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  const brief = coerceGateBrief(toolUse && toolUse.type === "tool_use" ? toolUse.input : null);
  if (!brief.reasons.length && !brief.learned.length) throw new InsightError("empty");
  await prisma.aiInsight.create({ data: { projectId, kind: "UPPSTART_GATE", content: brief as unknown as Prisma.InputJsonValue } });
  return brief;
}

// ADJUST: test the questions still open. PIVOT: rework the solution fields
// that didn't hold. Pure, like cardsForDecision.
export function cardsForUppstartDecision(
  outcome: PhaseGateOutcome,
  brief: GateBrief | null,
  labelFor: (key: string) => string,
  t: DraftText = draftText("sv"),
): { title: string; description: string }[] {
  if (outcome === "ADJUST") {
    return [...new Set(brief?.unanswered ?? [])].map((q) => ({
      title: `${t.cardTest}: ${q}`.slice(0, 200),
      description: t.cardTestWhy,
    }));
  }
  if (outcome === "PIVOT") {
    return [...new Set(brief?.fell ?? [])].map((key) => ({
      title: `${t.cardReworkSolution}: ${labelFor(key)}`,
      description: t.cardReworkSolutionWhy,
    }));
  }
  return [];
}

// ─── Lansering → Etablera (pilotens go/no-go) ───────────────────────────────

// Lansering (#327): the four steps of lib/pilot.ts — started with a metric
// per criterion, followed in the log, every criterion assessed, a plan
// forward. Each is met by the project's data or a tick. The go/no-go is
// what this gate records, so it isn't a criterion; neither is any of it a
// lock.
export const LANSERING_GATE_CRITERIA = LANSERING_STEPS;

export const MIN_LOG_ENTRIES = MIN_PILOT_LOG_ENTRIES;

export function logEntryCount(log: string | null | undefined): number {
  return logEntries(log);
}

export async function lanseringGateCriteria(
  projectId: string,
  slug: string,
): Promise<{ criteria: GateCriteria; logCount: number; outcomes: OutcomeCounts }> {
  const [done, evaluation, launch] = await Promise.all([
    prisma.initiativeChecklistItem.findMany({
      where: { projectId, completedAt: { not: null }, itemKey: { in: [...LANSERING_GATE_CRITERIA] } },
      select: { itemKey: true },
    }),
    prisma.pilotEvaluation.findUnique({ where: { projectSlug: slug }, select: { successCriteria: true, executionNotes: true, startedAt: true, criteriaResults: true } }),
    prisma.launchPlan.findUnique({ where: { projectSlug: slug }, select: { targetAudience: true, howToReach: true } }),
  ]);
  const doneKeys = new Set(done.map((d) => d.itemKey));
  const shown = lanseringStepsDone({ evaluation, launch });
  return {
    logCount: logEntries(evaluation?.executionNotes),
    outcomes: outcomeCounts(resultsFor(parseCriteria(evaluation?.successCriteria), evaluation?.criteriaResults)),
    criteria: LANSERING_GATE_CRITERIA.map((key) => ({ key, met: doneKeys.has(key) || shown[key] })),
  };
}

export async function runLanseringGateBrief(projectId: string, slug: string, userId: string): Promise<GateBrief> {
  const gate = await getAiClientFor({ task: "lansering.gate-brief", initiator: "USER", kind: "assist", userId, projectId, language: "project" });
  if (!gate.ok) throw new InsightError(gate.reason);

  const [project, evaluation, metrics, launch, previous] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true, summary: true } }),
    prisma.pilotEvaluation.findUnique({ where: { projectSlug: slug }, select: { successCriteria: true, executionNotes: true, resultsSummary: true, startedAt: true, criteriaResults: true } }),
    prisma.impactMetric.findMany({
      where: { projectSlug: slug },
      select: { label: true, unit: true, targetValue: true, currentValue: true, updates: { orderBy: { createdAt: "asc" }, select: { value: true, note: true, createdAt: true } } },
    }),
    prisma.launchPlan.findUnique({ where: { projectSlug: slug }, select: { targetAudience: true, howToReach: true, budgetOverview: true, whoPays: true } }),
    latestInsight<GateBrief>(projectId, "UPPSTART_GATE"),
  ]);
  if (!project) throw new InsightError("not_found");
  const OUTCOME_TEXT: Record<string, string> = { MET: "nådde", PARTLY: "nådde delvis", NOT_MET: "nådde inte" };
  const results = resultsFor(parseCriteria(evaluation?.successCriteria), evaluation?.criteriaResults);

  const content = [
    `Projekt: ${project.title} — ${project.summary ?? ""}`,
    evaluation?.startedAt ? `Piloten startade ${evaluation.startedAt.toISOString().slice(0, 10)}.` : "Inget startdatum angivet.",
    `Framgångskriterier och teamets bedömning:\n${
      results.map((r) => `- ${r.criterion}: ${r.outcome ? OUTCOME_TEXT[r.outcome] : "inte bedömt"}${r.note ? ` — ${r.note}` : ""}`).join("\n") || "(inga angivna)"
    }`,
    `Pilotlogg:\n${evaluation?.executionNotes?.trim() || "(inget loggat)"}`,
    evaluation?.resultsSummary?.trim() ? `Resultatsammanfattning:\n${evaluation.resultsSummary}` : "Ingen resultatsammanfattning.",
    `Impact-mätetal:\n${
      metrics
        .map(
          (m) =>
            `${m.label}: ${m.currentValue} ${m.unit}${m.targetValue ? ` (mål ${m.targetValue})` : ""}${
              m.updates.length
                ? ` — uppdateringar: ${m.updates.map((u) => `${u.createdAt.toISOString().slice(0, 10)} ${u.value}${u.note ? ` (${u.note})` : ""}`).join(", ")}`
                : " — inga rapporterade värden"
            }`,
        )
        .join("\n") || "(inga)"
    }`,
    launch
      ? `Plan framåt: vilka fler ${launch.targetAudience ?? "—"}; hur ${launch.howToReach ?? "—"}; vad det kostar ${launch.budgetOverview ?? "—"}; vem betalar ${launch.whoPays ?? "—"}`
      : "Ingen plan framåt.",
    previous ? `Fokus som sattes för piloten vid förra fasgrinden: ${previous.content.nextFocus.join(" | ")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await gate.client.messages.create(
    {
      model: TASK_MODEL,
      max_tokens: 3000,
      system: LANSERING_GATE_SYSTEM_PROMPT,
      tools: [LANSERING_GATE_TOOL],
      tool_choice: { type: "tool", name: LANSERING_GATE_TOOL.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
    },
    { timeout: 90_000, maxRetries: 1 },
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  const brief = coerceGateBrief(toolUse && toolUse.type === "tool_use" ? toolUse.input : null);
  if (!brief.reasons.length && !brief.learned.length) throw new InsightError("empty");
  await prisma.aiInsight.create({ data: { projectId, kind: "LANSERING_GATE", content: brief as unknown as Prisma.InputJsonValue } });
  return brief;
}

// ADJUST: measure what's still unclear. PIVOT: fix the criteria the pilot
// didn't meet. Pure, like the other two.
export type CardWords = { findOut: string; findOutWhy: string; unclear: string; unclearWhy: string; notMet: string; notMetWhy: string };

// The card prefixes for the criteria-based gates, in the project's language.
export function cardWords(gate: "lansering" | "etablera" | "skala", t: DraftText = draftText("sv")): CardWords {
  const base = { findOut: t.cardFindOut, findOutWhy: t.cardFindOutWhy };
  if (gate === "etablera") return { ...base, unclear: t.cardStrengthen, unclearWhy: t.cardStrengthenWhy, notMet: t.cardFixEtablera, notMetWhy: t.cardFixEtableraWhy };
  if (gate === "skala") return { ...base, unclear: t.cardFollowUp, unclearWhy: t.cardFollowUpWhy, notMet: t.cardReach, notMetWhy: t.cardReachWhy };
  return { ...base, unclear: t.cardMeasure, unclearWhy: t.cardMeasureWhy, notMet: t.cardFix, notMetWhy: t.cardFixWhy };
}

export function cardsForLanseringDecision(
  outcome: PhaseGateOutcome,
  brief: GateBrief | null,
  words: CardWords = cardWords("lansering"),
): { title: string; description: string }[] {
  if (outcome === "ADJUST") {
    const open = [...new Set(brief?.unanswered ?? [])].map((q) => ({
      title: `${words.findOut}: ${q}`.slice(0, 200),
      description: words.findOutWhy,
    }));
    const unclear = [...new Set(brief?.criteriaVerdicts.filter((c) => c.verdict === "unclear").map((c) => c.criterion) ?? [])].map((c) => ({
      title: `${words.unclear}: ${c}`.slice(0, 200),
      description: words.unclearWhy,
    }));
    return [...open, ...unclear];
  }
  if (outcome === "PIVOT") {
    return [...new Set(brief?.criteriaVerdicts.filter((c) => c.verdict === "not_met").map((c) => c.criterion) ?? [])].map((c) => ({
      title: `${words.notMet}: ${c}`.slice(0, 200),
      description: words.notMetWhy,
    }));
  }
  return [];
}

// What the gate decision means for the pilot's own go/no-go field.
export function pilotDecisionFor(outcome: PhaseGateOutcome): "GO" | "NO_GO" | null {
  if (outcome === "CONTINUE") return "GO";
  if (outcome === "PIVOT" || outcome === "PAUSE") return "NO_GO";
  return null;
}

// ─── Etablera → Skala ───────────────────────────────────────────────────────

// Etablera (#329): the four steps of lib/establish.ts. The review
// council's review is asked for in the gate and shown with its status, but
// isn't a criterion — the team can't tick off what an outside body does.
export const ETABLERA_GATE_CRITERIA = ETABLERA_STEPS;

export const ETABLERA_CARD_WORDS = cardWords("etablera");

export type CouncilReview = { status: string; outcomeNote: string | null } | null;

export async function etableraGateCriteria(projectId: string, slug: string): Promise<{ criteria: GateCriteria; review: CouncilReview }> {
  const [done, campaign, applications, partnerships, playbook, plan, review] = await Promise.all([
    prisma.initiativeChecklistItem.findMany({
      where: { projectId, completedAt: { not: null }, itemKey: { in: [...ETABLERA_GATE_CRITERIA] } },
      select: { itemKey: true },
    }),
    prisma.fundingCampaign.findUnique({ where: { projectId }, select: { id: true, _count: { select: { pledges: { where: { pledgeStatus: "confirmed" } } } } } }),
    prisma.fundingApplication.findMany({ where: { projectId, status: "awarded" }, select: { id: true } }),
    prisma.partnership.count({ where: { projectId, status: "active" } }),
    prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: slug, slug: "playbook" } }, select: { content: true } }),
    prisma.establishmentPlan.findUnique({ where: { projectSlug: slug }, select: { supporterBaseNotes: true } }),
    prisma.reviewCouncilRequest.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" }, select: { status: true, outcomeNote: true } }),
  ]);
  const doneKeys = new Set(done.map((d) => d.itemKey));
  const shown = etableraStepsDone({
    playbookHtml: playbook?.content,
    fundingSecured: applications.length > 0 || (campaign?._count.pledges ?? 0) > 0,
    activePartnerships: partnerships,
    supporterBaseNotes: plan?.supporterBaseNotes,
  });
  return { review, criteria: ETABLERA_GATE_CRITERIA.map((key) => ({ key, met: doneKeys.has(key) || shown[key] })) };
}

export async function runEtableraGateBrief(projectId: string, slug: string, userId: string): Promise<GateBrief> {
  const gate = await getAiClientFor({ task: "etablera.gate-brief", initiator: "USER", kind: "assist", userId, projectId, language: "project" });
  if (!gate.ok) throw new InsightError(gate.reason);

  const [project, plan, wikis, campaign, applications, partnerships, review, metrics, launch, previous] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true, summary: true } }),
    prisma.establishmentPlan.findUnique({ where: { projectSlug: slug }, select: { scaledProcessNotes: true, supporterBaseNotes: true } }),
    prisma.wikiPage.findMany({ where: { projectSlug: slug, slug: { in: ["finansieringsplan", "partnerskap", "playbook", "arbetsfloden"] } }, select: { slug: true, content: true } }),
    prisma.fundingCampaign.findUnique({
      where: { projectId },
      select: { title: true, goal: true, currency: true, status: true, pledges: { where: { pledgeStatus: "confirmed" }, select: { amount: true } } },
    }),
    prisma.fundingApplication.findMany({ where: { projectId }, select: { status: true, amountRequestedSek: true, outcome: true, outcomeAmountSek: true, fundingSource: { select: { name: true } } } }),
    prisma.partnership.findMany({ where: { projectId }, select: { type: true, status: true, description: true, organisation: { select: { name: true } } } }),
    prisma.reviewCouncilRequest.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" }, select: { status: true, outcomeNote: true } }),
    prisma.impactMetric.findMany({ where: { projectSlug: slug }, select: { label: true, unit: true, currentValue: true, targetValue: true, _count: { select: { updates: true } } } }),
    prisma.launchPlan.findUnique({ where: { projectSlug: slug }, select: { budgetOverview: true, whoPays: true } }),
    latestInsight<GateBrief>(projectId, "LANSERING_GATE"),
  ]);
  if (!project) throw new InsightError("not_found");
  const strip = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const wiki = (s: string) => wikis.find((w) => w.slug === s)?.content;
  const pledged = campaign?.pledges.reduce((sum, p) => sum + p.amount, 0) ?? 0;

  const content = [
    `Projekt: ${project.title} — ${project.summary ?? ""}`,
    wiki("playbook") ? `Så här gör vi (rutiner, vem gör vad, hur nya kommer igång): ${strip(wiki("playbook")!).slice(0, 1500)}` : "Inget dokument om hur verksamheten drivs.",
    wiki("arbetsfloden") ? `Arbetsflöden (äldre text): ${strip(wiki("arbetsfloden")!).slice(0, 600)}` : "",
    plan?.scaledProcessNotes ? `Processen (äldre text): ${plan.scaledProcessNotes}` : "",
    plan?.supporterBaseNotes ? `Människor runt projektet: ${plan.supporterBaseNotes}` : "Inget skrivet om människorna runt projektet.",
    launch ? `Driften kostar: ${launch.budgetOverview ?? "—"}; vem betalar: ${launch.whoPays ?? "—"}` : "",
    wiki("finansieringsplan") ? `Finansieringsplan: ${strip(wiki("finansieringsplan")!).slice(0, 1200)}` : "Ingen finansieringsplan.",
    campaign ? `Insamlingskampanj "${campaign.title}" (${campaign.status}): ${pledged} av ${campaign.goal} ${campaign.currency} insamlat` : "Ingen insamlingskampanj.",
    applications.length
      ? `Ansökningar: ${applications.map((a) => `${a.fundingSource.name}: ${a.status}${a.amountRequestedSek ? `, sökt ${a.amountRequestedSek} kr` : ""}${a.outcomeAmountSek ? `, beviljat ${a.outcomeAmountSek} kr` : ""}${a.outcome ? ` (${a.outcome})` : ""}`).join("; ")}`
      : "Inga finansieringsansökningar.",
    partnerships.length
      ? `Partnerskap: ${partnerships.map((p) => `${p.organisation.name} (${p.type}, ${p.status})${p.description ? ` — ${p.description}` : ""}`).join("; ")}`
      : "Inga registrerade partnerskap.",
    wiki("partnerskap") ? `Partnerskapsplan: ${strip(wiki("partnerskap")!).slice(0, 800)}` : "",
    review ? `Granskningsrådet: ${review.status}${review.outcomeNote ? ` — ${review.outcomeNote}` : ""}` : "Ingen granskning begärd.",
    `Impact: ${metrics.map((m) => `${m.label} ${m.currentValue} ${m.unit}${m.targetValue ? ` (mål ${m.targetValue})` : ""}${m._count.updates ? "" : " — inte rapporterat"}`).join("; ") || "inga mätetal"}`,
    previous ? `Fokus som sattes för Etablera vid fasgrinden efter piloten: ${previous.content.nextFocus.join(" | ")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await gate.client.messages.create(
    {
      model: TASK_MODEL,
      max_tokens: 3000,
      system: ETABLERA_GATE_SYSTEM_PROMPT,
      tools: [ETABLERA_GATE_TOOL],
      tool_choice: { type: "tool", name: ETABLERA_GATE_TOOL.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
    },
    { timeout: 90_000, maxRetries: 1 },
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  const brief = coerceGateBrief(toolUse && toolUse.type === "tool_use" ? toolUse.input : null);
  if (!brief.reasons.length && !brief.learned.length) throw new InsightError("empty");
  await prisma.aiInsight.create({ data: { projectId, kind: "ETABLERA_GATE", content: brief as unknown as Prisma.InputJsonValue } });
  return brief;
}

// ─── Skala → Impact ─────────────────────────────────────────────────────────

// Skala (#331): the five steps of lib/scaling.ts, each met by the data or
// a tick — never a lock.
export const SKALA_GATE_CRITERIA = SKALA_STEPS;

export const SKALA_CARD_WORDS = cardWords("skala");

export async function skalaGateCriteria(projectId: string, slug: string): Promise<{ criteria: GateCriteria }> {
  const [done, project, plan, instances] = await Promise.all([
    prisma.initiativeChecklistItem.findMany({
      where: { projectId, completedAt: { not: null }, itemKey: { in: [...SKALA_GATE_CRITERIA] } },
      select: { itemKey: true },
    }),
    prisma.project.findUnique({ where: { id: projectId }, select: { openForReplication: true } }),
    prisma.scalingPlan.findUnique({ where: { projectSlug: slug }, select: { goals: true, geographies: true, growthPath: true, coreFixed: true, teamOrLicenseModel: true, capitalPlan: true } }),
    prisma.projectInstance.findMany({ where: { parentSlug: slug }, select: { status: true } }),
  ]);
  const doneKeys = new Set(done.map((d) => d.itemKey));
  const shown = skalaStepsDone({
    plan,
    replicationOpened: !!project?.openForReplication || instances.length > 0,
    approvedInstance: instances.some((i) => i.status === "approved"),
  });
  return { criteria: SKALA_GATE_CRITERIA.map((key) => ({ key, met: doneKeys.has(key) || shown[key] })) };
}

const GROWTH_PATH_TEXT: Record<string, string> = {
  SELF: "växer själva (samma team, fler platser)",
  OTHERS: "andra startar egna lokala grupper",
  HANDOVER: "någon annan tar över, t.ex. en kommun",
  OPEN: "delar modellen fritt",
};

export async function runSkalaGateBrief(projectId: string, slug: string, userId: string): Promise<GateBrief> {
  const gate = await getAiClientFor({ task: "skala.gate-brief", initiator: "USER", kind: "assist", userId, projectId, language: "project" });
  if (!gate.ok) throw new InsightError(gate.reason);

  const [project, plan, choice, instances, forks, applications, metrics, previous] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true, summary: true, openForReplication: true } }),
    prisma.scalingPlan.findUnique({ where: { projectSlug: slug }, select: { goals: true, geographies: true, capitalPlan: true, teamOrLicenseModel: true, growthPath: true, coreFixed: true, coreAdaptable: true } }),
    prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: slug, slug: "skalningsval" } }, select: { content: true } }),
    prisma.projectInstance.findMany({ where: { parentSlug: slug }, select: { region: true, country: true, status: true } }),
    prisma.project.count({ where: { forkedFromProjectId: projectId } }),
    prisma.fundingApplication.findMany({ where: { projectId }, select: { status: true, outcomeAmountSek: true, fundingSource: { select: { name: true } } } }),
    prisma.impactMetric.findMany({ where: { projectSlug: slug }, select: { label: true, unit: true, currentValue: true, targetValue: true, _count: { select: { updates: true } } } }),
    latestInsight<GateBrief>(projectId, "ETABLERA_GATE"),
  ]);
  if (!project) throw new InsightError("not_found");
  const strip = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

  const content = [
    `Projekt: ${project.title} — ${project.summary ?? ""}`,
    plan
      ? `Teamets plan för att växa:\nVilka fler: ${plan.goals ?? "—"}\nVar / för vilka: ${plan.geographies ?? "—"}\nHur de växer: ${plan.growthPath ? GROWTH_PATH_TEXT[plan.growthPath] : "inte valt"}\nKärnan som måste vara lika: ${plan.coreFixed ?? "—"}\nFår anpassas lokalt: ${plan.coreAdaptable ?? "—"}\nFörsta nya platsen: ${plan.teamOrLicenseModel ?? "—"}\nPengar för att växa: ${plan.capitalPlan ?? "—"}`
      : "Ingen plan för att växa.",
    choice ? `AI:ns jämförelse av vägarna (underlag): ${strip(choice.content).slice(0, 1000)}` : "",
    `Öppet för replikering: ${project.openForReplication ? "ja" : "nej"}. Regionala instanser: ${instances.map((i) => `${i.region}${i.country ? `, ${i.country}` : ""} (${i.status})`).join("; ") || "inga"}. Forkar: ${forks}.`,
    applications.length ? `Finansiering: ${applications.map((a) => `${a.fundingSource.name}: ${a.status}${a.outcomeAmountSek ? ` (${a.outcomeAmountSek} kr)` : ""}`).join("; ")}` : "Inga finansieringsansökningar.",
    `Impact: ${metrics.map((m) => `${m.label} ${m.currentValue} ${m.unit}${m.targetValue ? ` (mål ${m.targetValue})` : ""}${m._count.updates ? "" : " — inte rapporterat"}`).join("; ") || "inga mätetal"}`,
    previous ? `Fokus som sattes för Skala vid förra fasgrinden: ${previous.content.nextFocus.join(" | ")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await gate.client.messages.create(
    {
      model: TASK_MODEL,
      max_tokens: 3000,
      system: SKALA_GATE_SYSTEM_PROMPT,
      tools: [SKALA_GATE_TOOL],
      tool_choice: { type: "tool", name: SKALA_GATE_TOOL.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
    },
    { timeout: 90_000, maxRetries: 1 },
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  const brief = coerceGateBrief(toolUse && toolUse.type === "tool_use" ? toolUse.input : null);
  if (!brief.reasons.length && !brief.learned.length) throw new InsightError("empty");
  await prisma.aiInsight.create({ data: { projectId, kind: "SKALA_GATE", content: brief as unknown as Prisma.InputJsonValue } });
  return brief;
}
