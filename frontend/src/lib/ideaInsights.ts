import { methodStatus } from "@/lib/fieldTestRules";
import type Anthropic from "@anthropic-ai/sdk";
import { wrapUntrusted } from "@/lib/untrusted";
import type { AiInsightKind, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAiClientFor } from "@/lib/aiMode";
import { getFieldProvenance } from "@/lib/fieldProvenance";
import { logger } from "@/lib/logger";
import { namesAreGrounded } from "@/lib/grounding";
import { LEAN_CANVAS_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/fields";
import {
  CRITIQUE_SYSTEM_PROMPT,
  CRITIQUE_TOOL,
  INTERVIEW_SYNTHESIS_SYSTEM_PROMPT,
  INTERVIEW_SYNTHESIS_TOOL,
} from "@/lib/prompts/ideaInsights";
import { TASK_MODEL } from "@/lib/aiModels";

const MODEL = TASK_MODEL;
const REQUEST_OPTIONS = { timeout: 90_000, maxRetries: 1 };

// Canvas fields are addressed as "<entity>.<field>" in insights, e.g.
// "leanCanvas.problem" — the same entity/field pair FieldProvenance uses.
export const CANVAS_FIELD_KEYS: readonly string[] = [
  ...LEAN_CANVAS_FIELDS.map((f) => `leanCanvas.${f}`),
  ...VALUE_PROPOSITION_FIELDS.map((f) => `valueProposition.${f}`),
  ...IMPACT_MODEL_FIELDS.map((f) => `impactModel.${f}`),
];

export type CanvasFieldEntity = "leanCanvas" | "valueProposition" | "impactModel";

export function splitFieldKey(key: string): { entity: CanvasFieldEntity; field: string } | null {
  const [entity, field] = key.split(".");
  if ((entity === "leanCanvas" || entity === "valueProposition" || entity === "impactModel") && field && CANVAS_FIELD_KEYS.includes(key)) {
    return { entity, field };
  }
  return null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

// ─── Kritikern ──────────────────────────────────────────────────────────────

export type CritiquePoint = { text: string; field: string | null; severity: "high" | "medium" };
export type CritiqueContent = { points: CritiquePoint[] };

// namesAreGrounded lives in lib/grounding.ts (shared with block iteration,
// which must not pull in this module's Prisma/AI imports); re-exported here.
export { namesAreGrounded } from "@/lib/grounding";

export function coerceCritique(raw: unknown, source?: string): CritiqueContent {
  const points = Array.isArray((raw as { points?: unknown })?.points) ? (raw as { points: unknown[] }).points : [];
  return {
    points: points
      .filter((p) => source === undefined || namesAreGrounded((p as Record<string, unknown> | null)?.names, source))
      .map((p) => {
        const o = (p ?? {}) as Record<string, unknown>;
        const field = str(o.field);
        return {
          text: str(o.text),
          // An unknown field key is dropped, not trusted — the point stays.
          field: field && CANVAS_FIELD_KEYS.includes(field) ? field : null,
          severity: o.severity === "high" ? ("high" as const) : ("medium" as const),
        };
      })
      .filter((p) => p.text)
      .slice(0, 3),
  };
}

// ─── Intervjusammanfattning ─────────────────────────────────────────────────

export type Verdict = {
  field: string;
  verdict: "confirmed" | "refuted" | "unclear";
  reason: string;
  interviewIds: string[];
};
export type SynthesisContent = { learnings: string[]; verdicts: Verdict[]; interviewCount: number };

// Grounding is enforced here: a verdict must be about an assumption we
// asked about and cite interviews that exist; "confirmed"/"refuted" with
// no valid citation is downgraded to "unclear" rather than trusted.
export function coerceSynthesis(raw: unknown, assumptionKeys: Set<string>, interviewIds: Set<string>): Omit<SynthesisContent, "interviewCount"> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const learnings = Array.isArray(o.learnings) ? o.learnings.map(str).filter(Boolean).slice(0, 5) : [];
  const verdicts: Verdict[] = [];
  const seen = new Set<string>();
  for (const v of Array.isArray(o.verdicts) ? o.verdicts : []) {
    const r = (v ?? {}) as Record<string, unknown>;
    const field = str(r.field);
    if (!assumptionKeys.has(field) || seen.has(field)) continue;
    const ids = Array.isArray(r.interview_ids) ? [...new Set(r.interview_ids.map(str).filter((id) => interviewIds.has(id)))] : [];
    const claimed = r.verdict === "confirmed" || r.verdict === "refuted" ? r.verdict : "unclear";
    verdicts.push({ field, verdict: ids.length ? claimed : "unclear", reason: str(r.reason), interviewIds: ids });
    seen.add(field);
  }
  return { learnings, verdicts };
}

// ─── Running them ───────────────────────────────────────────────────────────

async function callTool(client: Anthropic, system: string, tool: Anthropic.Tool, content: string): Promise<unknown> {
  const response = await client.messages.create(
    {
      model: MODEL,
      max_tokens: 3000,
      system,
      tools: [tool],
      tool_choice: { type: "tool", name: tool.name },
      messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }],
    },
    REQUEST_OPTIONS,
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  return toolUse && toolUse.type === "tool_use" ? toolUse.input : null;
}

function canvasText(entity: string, row: Record<string, unknown> | null, fields: readonly string[]): string {
  return fields.map((f) => `${entity}.${f}: ${str(row?.[f]) || "(tomt)"}`).join("\n");
}

export class InsightError extends Error {}

// Kritikern: runs automatically after the Idé fill (AGENT), and on request
// ("Granska igen"). userId null for the automatic run (bounded, once per
// project); the project's monthly AI budget applies either way.
// jobId: the Idé fill's job, when Kritikern runs as its last section (steg 9).
export async function runCritique(projectId: string, userId: string | null, jobId?: string): Promise<CritiqueContent> {
  const gate = userId
    ? await getAiClientFor({ task: "idea.critique", initiator: "USER", kind: "assist", userId, projectId, language: "project" })
    : await getAiClientFor({ task: "idea.critique", initiator: "BACKGROUND", jobId: jobId ?? `critique:${projectId}`, kind: "assist", userId: null, projectId, language: "project" });
  if (!gate.ok) throw new InsightError(gate.reason);

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      title: true, summary: true, description: true, slug: true, leanCanvas: true, valueProposition: true, impactModel: true,
      marketScanEntries: { select: { name: true, type: true, description: true } },
    },
  });
  if (!project) throw new InsightError("not_found");

  const content =
    `Projekt: ${project.title}\nSammanfattning: ${project.summary ?? ""}\nBeskrivning: ${(project.description ?? "").replace(/<[^>]*>/g, " ")}\n\n` +
    `Social Lean Canvas:\n${canvasText("leanCanvas", project.leanCanvas as Record<string, unknown> | null, LEAN_CANVAS_FIELDS)}\n\n` +
    `Impactmodell (förändringsteorin bakom leanCanvas.impact):\n${canvasText("impactModel", project.impactModel as Record<string, unknown> | null, IMPACT_MODEL_FIELDS)}\n\n` +
    `Värdeerbjudande:\n${canvasText("valueProposition", project.valueProposition as Record<string, unknown> | null, VALUE_PROPOSITION_FIELDS)}\n\n` +
    `Omvärldsbevakning:\n${project.marketScanEntries.map((e) => `- ${e.name} (${e.type}): ${e.description}`).join("\n") || "(inget)"}`;

  const raw = await callTool(gate.client, CRITIQUE_SYSTEM_PROMPT, CRITIQUE_TOOL, content);
  const critique = coerceCritique(raw, content);
  const proposed = coerceCritique(raw).points.length;
  if (proposed > critique.points.length) {
    logger.info("critique: dropped points naming things not in the source", { projectId, dropped: proposed - critique.points.length });
  }
  if (!critique.points.length) throw new InsightError("empty");
  await prisma.aiInsight.create({ data: { projectId, kind: "CRITIQUE", content: critique as unknown as Prisma.InputJsonValue } });
  return critique;
}

// The canvas fields with content that are not tested yet (Utkast or
// Antagande, lib/fieldTestRules.ts): what interviews and tests should probe.
// A confirmed assumption is still untested, so it stays on the list.
export async function currentAssumptions(projectId: string, slug: string): Promise<{ key: string; text: string }[]> {
  const [lc, vp, im, lcProv, vpProv, imProv] = await Promise.all([
    prisma.leanCanvas.findUnique({ where: { projectSlug: slug } }),
    prisma.valueProposition.findUnique({ where: { projectSlug: slug } }),
    prisma.impactModel.findUnique({ where: { projectSlug: slug } }),
    getFieldProvenance(projectId, "leanCanvas"),
    getFieldProvenance(projectId, "valueProposition"),
    getFieldProvenance(projectId, "impactModel"),
  ]);
  const out: { key: string; text: string }[] = [];
  for (const f of LEAN_CANVAS_FIELDS) {
    const text = str((lc as Record<string, unknown> | null)?.[f]);
    if (text && methodStatus(text, lcProv[f]) !== "tested") out.push({ key: `leanCanvas.${f}`, text });
  }
  for (const f of VALUE_PROPOSITION_FIELDS) {
    const text = str((vp as Record<string, unknown> | null)?.[f]);
    if (text && methodStatus(text, vpProv[f]) !== "tested") out.push({ key: `valueProposition.${f}`, text });
  }
  for (const f of IMPACT_MODEL_FIELDS) {
    const text = str((im as Record<string, unknown> | null)?.[f]);
    if (text && methodStatus(text, imProv[f]) !== "tested") out.push({ key: `impactModel.${f}`, text });
  }
  return out;
}

export async function runInterviewSynthesis(projectId: string, slug: string, userId: string): Promise<SynthesisContent> {
  const interviews = await prisma.interviewLogEntry.findMany({
    where: { projectSlug: slug },
    orderBy: { date: "asc" },
    select: { id: true, date: true, personaName: true, painPoint: true, validated: true, quotes: true },
  });
  // Answers to the interview form (#616) count as interviews too.
  const { interviewAnswerLines } = await import("@/lib/interviews");
  const answers = await interviewAnswerLines(projectId);
  if (!interviews.length && !answers.length) throw new InsightError("no_interviews");

  const gate = await getAiClientFor({ task: "idea.interview-synthesis", initiator: "USER", kind: "assist", userId, projectId, stepKey: "target_audience_interviews", language: "project" });
  if (!gate.ok) throw new InsightError(gate.reason);

  const assumptions = await currentAssumptions(projectId, slug);
  const content =
    `Intervjuer:\n${interviews
      .map(
        (i) =>
          `[${i.id}] ${i.personaName} (${i.date.toISOString().slice(0, 10)}) — problem enligt personen: ${i.painPoint}` +
          // An unticked box only means nobody ticked it, not "not confirmed".
          `${i.quotes ? ` — citat/anteckningar: ${i.quotes}` : ""}${i.validated ? " — initiativtagaren bedömde problemet som bekräftat" : ""}`,
      )
      .join("\n") || "(inga loggade)"}\n\n` +
    (answers.length ? `Svar från intervjuformuläret och direktintervjuer:\n${answers.map((a) => `[${a.id}] ${a.line}`).join("\n")}\n\n` : "") +
    `Antaganden:\n${assumptions.map((a) => `${a.key}: ${a.text}`).join("\n") || "(inga)"}`;

  const parsed = coerceSynthesis(
    await callTool(gate.client, INTERVIEW_SYNTHESIS_SYSTEM_PROMPT, INTERVIEW_SYNTHESIS_TOOL, content),
    new Set(assumptions.map((a) => a.key)),
    new Set([...interviews.map((i) => i.id), ...answers.map((a) => a.id)]),
  );
  const synthesis: SynthesisContent = { ...parsed, interviewCount: interviews.length + answers.length };
  await prisma.aiInsight.create({ data: { projectId, kind: "INTERVIEW_SYNTHESIS", content: synthesis as unknown as Prisma.InputJsonValue } });
  return synthesis;
}

export async function latestInsight<T>(projectId: string, kind: AiInsightKind): Promise<{ content: T; createdAt: Date } | null> {
  const row = await prisma.aiInsight.findFirst({ where: { projectId, kind }, orderBy: { createdAt: "desc" } });
  return row ? { content: row.content as unknown as T, createdAt: row.createdAt } : null;
}
