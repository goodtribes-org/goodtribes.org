import type Anthropic from "@anthropic-ai/sdk";
import { wrapUntrusted } from "@/lib/untrusted";
import type { AiMode, FieldKnowledgeStatus, MarketScanEntryType, ProjectAmbition, TeamMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CATEGORIES } from "@/lib/categories";
import { logger } from "@/lib/logger";
import { startAiJob } from "@/lib/aiJobs";
import { getAiClientFor } from "@/lib/aiMode";
import { getAgentUser } from "@/lib/aiAgents";
import { escapeHtml } from "@/lib/renderBody";
import { draftText, type DraftText } from "@/lib/aiLanguage";
import { getFieldProvenance, recordAiWrite } from "@/lib/fieldProvenance";
import { createAiSuggestion, decideAiPlacement } from "@/lib/aiSuggestions";
import { runCritique } from "@/lib/ideaInsights";
import { snapshotImpactModel } from "@/lib/impactModelVersions";
import { LEAN_CANVAS_FIELDS, LEAN_CANVAS_STORED_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/fields";
import { htmlToText } from "@/lib/htmlToText";
import { creditAiForStep } from "@/lib/ideaStepCards";
import {
  BASICS_SYSTEM_PROMPT,
  BASICS_TOOL,
  IMPACT_MODEL_SYSTEM_PROMPT,
  IMPACT_MODEL_TOOL,
  INTERVIEW_GUIDE_SYSTEM_PROMPT,
  INTERVIEW_GUIDE_TOOL,
  LEAN_CANVAS_SYSTEM_PROMPT,
  LEAN_CANVAS_TOOL,
  MARKET_SCAN_SYSTEM_PROMPT,
  MARKET_SCAN_TOOL,
  VALUE_PROPOSITION_SYSTEM_PROMPT,
  VALUE_PROPOSITION_TOOL,
} from "@/lib/prompts/ideaFill";
import { TASK_MODEL, type AiModelTier } from "@/lib/aiModels";

const MODEL = TASK_MODEL;
// Each fill call gets a hard ceiling (the SDK default is 10 minutes with
// retries) so a stuck request fails the section instead of leaving the
// overview page "writing" forever.
const REQUEST_OPTIONS = { timeout: 90_000, maxRetries: 1 };

// ─── Fill status (drives the overview page's placeholders) ──────────────────

export const FILL_SECTIONS = ["about", "leanCanvas", "impactModel", "valueProposition", "marketScan", "interviewGuide", "critique"] as const;
export type FillSection = (typeof FILL_SECTIONS)[number];
export type FillState = "pending" | "running" | "done" | "failed" | "skipped";
export type FillStatus = Partial<Record<FillSection, FillState>>;

const FILL_STATES: readonly string[] = ["pending", "running", "done", "failed", "skipped"];

export function parseFillStatus(raw: unknown): FillStatus {
  const o = (raw ?? {}) as Record<string, unknown>;
  const out: FillStatus = {};
  for (const s of FILL_SECTIONS) if (typeof o[s] === "string" && FILL_STATES.includes(o[s] as string)) out[s] = o[s] as FillState;
  return out;
}

// A section still waiting with no live job behind it was cut short — show it
// as failed so the page stops waiting and offers a retry. The page only asks
// when no job is alive (steg 9, #552); the grace covers the moment between
// writing the status and making the job.
const STALE_AFTER_MS = 60_000;
export function withStaleAsFailed(status: FillStatus, updatedAt: Date, now = Date.now()): FillStatus {
  if (now - updatedAt.getTime() < STALE_AFTER_MS) return status;
  const out: FillStatus = { ...status };
  for (const s of FILL_SECTIONS) if (out[s] === "pending" || out[s] === "running") out[s] = "failed";
  return out;
}

// What a fill runs when nothing else is asked for. The value proposition and
// the impact model are Uppstart's since #326 (lib/uppstartFill.ts).
export const IDEA_FILL_DEFAULT_SECTIONS: FillSection[] = ["leanCanvas", "marketScan", "interviewGuide", "critique"];
// Sections only an AGENT run does; ASSIST skips them.
const AGENT_ONLY_SECTIONS: FillSection[] = ["marketScan", "interviewGuide", "critique"];

// The status a new project starts with: exactly the sections runIdeaFill
// will run, so the page stops waiting when the last one is done. A section
// left "pending" that nothing runs kept the overview saying "we're going
// through your idea" until it went stale.
export function initialFillStatus(agent: boolean): FillStatus {
  const out: FillStatus = { about: "done" };
  for (const s of IDEA_FILL_DEFAULT_SECTIONS) out[s] = !agent && AGENT_ONLY_SECTIONS.includes(s) ? "skipped" : "pending";
  return out;
}

export function isFillInProgress(status: FillStatus): boolean {
  return Object.values(status).some((s) => s === "pending" || s === "running");
}

// Atomic per-key update — the sections run in parallel, so a
// read-modify-write of the whole JSON would lose updates.
export async function setFillState(dreamId: string, section: FillSection, state: FillState) {
  await prisma.$executeRaw`
    UPDATE "DreamConversation"
    SET "fillStatus" = COALESCE("fillStatus", '{}'::jsonb) || jsonb_build_object(${section}::text, ${state}::text),
        "updatedAt" = NOW()
    WHERE id = ${dreamId}`;
}

// ─── Pure parsing (unit tested) ─────────────────────────────────────────────

export type Basis = "user" | "inferred";
export type ProposedField = { value: string; basis: Basis };

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function proposed(v: unknown): ProposedField {
  const o = (v ?? {}) as Record<string, unknown>;
  return { value: str(o.value), basis: o.basis === "user" ? "user" : "inferred" };
}

export function statusFor(_basis: Basis): FieldKnowledgeStatus {
  // Text the AI wrote is a draft (Utkast) until a person confirms it, also
  // when it retells what the initiativtagare said (Blueprint: AI-utkast is
  // never an Antagande of its own). Kept as a function so the basis can
  // matter again without touching the call sites.
  return "ANTAR";
}

export type Basics = {
  title: ProposedField;
  summary: ProposedField;
  description: ProposedField;
  category: string;
  tags: string[];
  sdgGoals: number[];
  conditions: { weeklyHours: number | null; teamMode: TeamMode | null; ambition: ProjectAmbition | null };
  openQuestions: string[];
};

// The hard rules are enforced here, not trusted to the prompt: at most 3
// SDGs, a known category, sane hours.
export function coerceBasics(raw: unknown): Basics {
  const o = (raw ?? {}) as Record<string, unknown>;
  const hours = typeof o.weekly_hours === "number" && Number.isFinite(o.weekly_hours) ? Math.round(o.weekly_hours) : null;
  return {
    title: proposed(o.title),
    summary: proposed(o.summary),
    description: proposed(o.description),
    category: CATEGORIES.includes(str(o.category)) ? str(o.category) : "",
    tags: Array.isArray(o.tags) ? o.tags.map(str).filter(Boolean).slice(0, 8) : [],
    sdgGoals: Array.isArray(o.sdg_goals)
      ? [...new Set(o.sdg_goals.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 17))].slice(0, 3)
      : [],
    conditions: {
      weeklyHours: hours !== null && hours >= 0 && hours <= 80 ? hours : null,
      teamMode: o.team_mode === "SOLO" || o.team_mode === "SMALL" || o.team_mode === "TEAM" ? o.team_mode : null,
      ambition: o.ambition === "HOBBY" || o.ambition === "VENTURE" ? o.ambition : null,
    },
    openQuestions: Array.isArray(o.open_questions) ? [...new Set(o.open_questions.map(str).filter(Boolean))].slice(0, 20) : [],
  };
}

// Only known fields with content — an empty proposal is never written.
export function coerceProposals(raw: unknown, fields: readonly string[]): Record<string, ProposedField> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, ProposedField> = {};
  for (const f of fields) {
    const p = proposed(o[f]);
    if (p.value) out[f] = p;
  }
  return out;
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
}

// Every URL that actually came back from a web search in this response.
export function searchResultUrls(content: Anthropic.ContentBlock[]): Set<string> {
  const urls = new Set<string>();
  for (const block of content) {
    if (block.type !== "web_search_tool_result" || !Array.isArray(block.content)) continue;
    for (const r of block.content) if (r.type === "web_search_result" && r.url) urls.add(normalizeUrl(r.url));
  }
  return urls;
}

export type MarketScanProposal = {
  type: MarketScanEntryType;
  name: string;
  // A canvas field key ("leanCanvas.customerSegments"), when the model gave a
  // known one (#207).
  linkedField?: string | null;
  description: string;
  relevance: string;
  sourceUrl: string;
};

const SCAN_TYPES: readonly string[] = ["COMPETITOR", "PARTNER_PROSPECT", "TREND", "REGULATION"];

// "AI never makes up facts": an entry is kept only if its source is a page
// that really appeared in the search results — anything else is dropped.
export type MarketScanConclusionDraft = { strengths: string; gap: string; firstContacts: string } | null;

// The scan's conclusion, only when it says something.
export function coerceMarketScanConclusion(raw: unknown): MarketScanConclusionDraft {
  const c = ((raw ?? {}) as { conclusion?: Record<string, unknown> }).conclusion ?? {};
  const out = { strengths: str(c.strengths), gap: str(c.gap), firstContacts: str(c.first_contacts) };
  return out.strengths || out.gap || out.firstContacts ? out : null;
}

export function coerceMarketScan(raw: unknown, allowedUrls: Set<string>, knownFields?: Set<string>): MarketScanProposal[] {
  const entries = Array.isArray((raw as { entries?: unknown })?.entries) ? (raw as { entries: unknown[] }).entries : [];
  const out: MarketScanProposal[] = [];
  for (const e of entries) {
    const o = (e ?? {}) as Record<string, unknown>;
    const sourceUrl = str(o.source_url);
    if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl) || !allowedUrls.has(normalizeUrl(sourceUrl))) continue;
    if (!str(o.name) || !str(o.description)) continue;
    out.push({
      type: (SCAN_TYPES.includes(str(o.type)) ? str(o.type) : "COMPETITOR") as MarketScanEntryType,
      name: str(o.name).slice(0, 200),
      description: str(o.description),
      relevance: str(o.relevance),
      sourceUrl,
      linkedField: knownFields?.has(str(o.linked_field)) ? str(o.linked_field) : null,
    });
  }
  return out.slice(0, 8);
}

// The model sometimes writes markdown (**bold**) inside plain strings;
// escaped as-is it shows up as literal asterisks. Escape first, then turn
// **x** into <strong>.
function inline(text: string): string {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*\*/g, "");
}

export function interviewGuideHtml(raw: unknown, t: DraftText = draftText("sv")): string | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  // Each question names the assumption it tests (plain strings still work).
  const questions = (Array.isArray(o.questions) ? o.questions : [])
    .map((q) => (typeof q === "string" ? { q: str(q), tests: "" } : { q: str((q as Record<string, unknown>)?.question), tests: str((q as Record<string, unknown>)?.tests) }))
    .filter((q) => q.q);
  if (questions.length < 3) return null;
  const tips = Array.isArray(o.tips) ? o.tips.map(str).filter(Boolean) : [];
  const parts = [
    `<p><em>${escapeHtml(t.draftNote)}</em></p>`,
    str(o.purpose) ? `<h2>${escapeHtml(t.hPurpose)}</h2><p>${inline(str(o.purpose))}</p>` : "",
    str(o.who) ? `<h2>${escapeHtml(t.hWhoToInterview)}</h2><p>${inline(str(o.who))}</p>` : "",
    `<h2>${escapeHtml(t.hQuestions)}</h2><ol>${questions
      .map((q) => `<li>${inline(q.q)}${q.tests ? `<br><em>${escapeHtml(t.hTests)}: ${escapeHtml(q.tests)}</em>` : ""}</li>`)
      .join("")}</ol>`,
    tips.length ? `<h2>${escapeHtml(t.hTips)}</h2><ul>${tips.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>` : "",
  ];
  return parts.filter(Boolean).join("");
}

// The canvas fields the team still only assumes, with their text, for the
// interview guide's prompt.
async function assumptionsForGuide(projectId: string, slug: string, locale: string | null | undefined): Promise<string> {
  const { currentAssumptions } = await import("@/lib/ideaInsights");
  const { getCanvasFieldLabels } = await import("@/lib/canvasFieldLabels");
  const [list, labels] = await Promise.all([currentAssumptions(projectId, slug), getCanvasFieldLabels(locale ?? "sv")]);
  if (list.length === 0) return "Antaganden att testa: inga listade.";
  return `Antaganden att testa:\n${list.map((a) => `- ${labels[a.key] ?? a.key}: ${a.text}`).join("\n")}`;
}

// "Föreslå intervjufrågor" on the phase page: the same guide the Idé fill
// writes, on request, from the project's text, Drömsamtalet (if any) and the
// assumptions the team still hasn't confirmed. Returns the guide's HTML.
export async function draftInterviewGuide(
  client: Anthropic,
  p: { projectId: string; projectSlug: string },
): Promise<string | null> {
  const project = await prisma.project.findUnique({
    where: { id: p.projectId },
    select: { title: true, summary: true, description: true, contentLocale: true, dreamConversation: { select: { roomId: true } } },
  });
  if (!project) return null;
  const transcript = project.dreamConversation ? await buildTranscript(project.dreamConversation.roomId) : "";
  const context =
    `Projekt: ${project.title}\nSammanfattning: ${project.summary ?? ""}\nBeskrivning: ${(project.description ?? "").replace(/<[^>]*>/g, " ")}` +
    (transcript ? `\n\nDrömsamtalet:\n${transcript}` : "") +
    `\n\n${await assumptionsForGuide(p.projectId, p.projectSlug, project.contentLocale)}`;
  return interviewGuideHtml(
    await callTool(client, { system: INTERVIEW_GUIDE_SYSTEM_PROMPT, tool: INTERVIEW_GUIDE_TOOL, content: context }),
    draftText(project.contentLocale),
  );
}

// ─── Model calls ────────────────────────────────────────────────────────────

export async function buildTranscript(roomId: string): Promise<string> {
  const history = await prisma.message.findMany({
    where: { roomId, hiddenAt: null },
    orderBy: { createdAt: "asc" },
    select: { isAi: true, body: true },
  });
  return history
    .map((m) => `${m.isAi ? "Idécoachen" : "Initiativtagaren"}: ${htmlToText(m.body).replace(/\n/g, " ")}`)
    .join("\n");
}

async function callTool(
  client: Anthropic,
  params: { system: string; tool: Anthropic.Tool; content: string; maxTokens?: number; tier?: AiModelTier },
): Promise<unknown> {
  const response = await client.messages.create({
    // A cheaper tier than the task's when the step holds up on it (steg 11, #522); never a dearer one.
    model: params.tier ?? MODEL,
    max_tokens: params.maxTokens ?? 4000,
    system: params.system,
    tools: [params.tool],
    tool_choice: { type: "tool", name: params.tool.name },
    messages: [{ role: "user", content: wrapUntrusted("projektets material", params.content) }],
  }, REQUEST_OPTIONS);
  const toolUse = response.content.find((b) => b.type === "tool_use");
  return toolUse && toolUse.type === "tool_use" ? toolUse.input : null;
}

export async function generateBasics(client: Anthropic, transcript: string): Promise<Basics> {
  const raw = await callTool(client, { system: BASICS_SYSTEM_PROMPT, tool: BASICS_TOOL, content: `Här är samtalet:\n\n${transcript}`, tier: "fast" });
  return coerceBasics(raw);
}

// Web search + a report tool in one call. Not forced (forcing the report
// tool would skip the searching); the model searches, then reports. A
// long search can come back as pause_turn — continue it a few times.
export async function researchMarket(
  client: Anthropic,
  context: string,
  knownFields?: Set<string>,
): Promise<{ entries: MarketScanProposal[]; conclusion: MarketScanConclusionDraft }> {
  // The basic web search variant: the dynamic-filtering one (_20260209)
  // runs code between searches and regularly took over two minutes here;
  // three plain searches are enough for a first scan.
  const tools: Anthropic.ToolUnion[] = [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }, MARKET_SCAN_TOOL];
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: wrapUntrusted("projektets material", context) }];
  const allContent: Anthropic.ContentBlock[] = [];
  for (let i = 0; i < 2; i++) {
    const response = await client.messages.create({
      model: MODEL,
      // After three searches the reply used to hit 4000 tokens before the
      // report was done, and the report came back empty: no finds saved,
      // the call still paid for (#730, measured 2026-12-14).
      max_tokens: 16000,
      system: MARKET_SCAN_SYSTEM_PROMPT,
      tools,
      messages,
    }, { timeout: 240_000, maxRetries: 0 });
    allContent.push(...response.content);
    const report = response.content.find((b) => b.type === "tool_use" && b.name === MARKET_SCAN_TOOL.name);
    if (report && report.type === "tool_use") {
      const entries = coerceMarketScan(report.input, searchResultUrls(allContent), knownFields);
      // A conclusion only stands on real, sourced finds.
      return { entries, conclusion: entries.length ? coerceMarketScanConclusion(report.input) : null };
    }
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  return { entries: [], conclusion: null };
}

// ─── Applying proposals (the never-overwrite rule) ──────────────────────────

type CanvasEntity = "leanCanvas" | "valueProposition" | "impactModel";

// Writes (as AI drafts) what AI may write and turns the rest into
// suggestions next to the field — see decideAiPlacement.
export async function applyCanvas(
  projectId: string,
  projectSlug: string,
  entity: CanvasEntity,
  proposals: Record<string, ProposedField>,
  mode: AiMode,
): Promise<{ written: number }> {
  const [row, provenance] = await Promise.all([
    entity === "leanCanvas"
      ? prisma.leanCanvas.findUnique({ where: { projectSlug } })
      : entity === "impactModel"
        ? prisma.impactModel.findUnique({ where: { projectSlug } })
        : prisma.valueProposition.findUnique({ where: { projectSlug } }),
    getFieldProvenance(projectId, entity),
  ]);
  const current = (row ?? {}) as Record<string, unknown>;
  const writes: [string, ProposedField][] = [];
  const suggestions: [string, ProposedField][] = [];
  for (const [field, p] of Object.entries(proposals)) {
    if (decideAiPlacement(mode, current[field] as string | null, provenance[field]) === "write") writes.push([field, p]);
    else suggestions.push([field, p]);
  }

  await prisma.$transaction(async (tx) => {
    if (writes.length) {
      const data = Object.fromEntries(writes.map(([f, p]) => [f, p.value]));
      const fields: readonly string[] = entity === "leanCanvas" ? LEAN_CANVAS_STORED_FIELDS : VALUE_PROPOSITION_FIELDS;
      if (entity === "leanCanvas") {
        const canvas = await tx.leanCanvas.upsert({ where: { projectSlug }, create: { projectSlug, ...data }, update: data });
        await tx.leanCanvasVersion.create({ data: { projectSlug, ...Object.fromEntries(fields.map((f) => [f, (canvas as Record<string, unknown>)[f]])) } });
      } else if (entity === "impactModel") {
        await tx.impactModel.upsert({ where: { projectSlug }, create: { projectSlug, ...data }, update: data });
        await snapshotImpactModel(tx, projectSlug, null);
      } else {
        const canvas = await tx.valueProposition.upsert({ where: { projectSlug }, create: { projectSlug, ...data }, update: data });
        await tx.valuePropositionVersion.create({ data: { projectSlug, ...Object.fromEntries(fields.map((f) => [f, (canvas as Record<string, unknown>)[f]])) } });
      }
      for (const [field, p] of writes) await recordAiWrite(tx, { projectId, entity, field, status: statusFor(p.basis) });
    }
    for (const [field, p] of suggestions) await createAiSuggestion(tx, { projectId, entity, field, content: p.value, task: "idea.fill" });
  });
  return { written: writes.length };
}

// ─── Impact model ───────────────────────────────────────────────────────────

// The impact model builds on the canvas: its chain has to end in the
// canvas's Impact block and start from the project's purpose, so the
// canvas text (whatever is there, human or AI) goes into the prompt.
export function impactModelContext(base: string, canvas: Record<string, unknown> | null): string {
  const s = (k: string) => (typeof canvas?.[k] === "string" ? (canvas[k] as string).trim() : "");
  const lines = [
    ["Syfte", s("purpose")],
    ["Impact (kedjans slutpunkt)", s("impact")],
    ["Kundsegment", s("customerSegments")],
    ["Lösning", s("solution")],
    ["Problem (från tidigare Lean Canvas)", s("problem")],
  ].filter(([, v]) => v);
  if (!lines.length) return base;
  return `${base}\n\nSocial Lean Canvas hittills:\n${lines.map(([k, v]) => `- ${k}: ${v}`).join("\n")}`;
}

// One call → the six steps, placed by the never-overwrite rule. Shared by
// the background Idé fill and the impact model page's AI button.
export async function fillImpactModel(
  client: Anthropic,
  p: { projectId: string; projectSlug: string; mode: AiMode; context: string },
): Promise<{ written: number; proposed: number }> {
  const canvas = await prisma.leanCanvas.findUnique({ where: { projectSlug: p.projectSlug } });
  const raw = await callTool(client, {
    system: IMPACT_MODEL_SYSTEM_PROMPT,
    tool: IMPACT_MODEL_TOOL,
    content: impactModelContext(p.context, canvas as Record<string, unknown> | null),
    tier: "fast",
  });
  const proposals = coerceProposals(raw, IMPACT_MODEL_FIELDS);
  const { written } = await applyCanvas(p.projectId, p.projectSlug, "impactModel", proposals, p.mode);
  return { written, proposed: Object.keys(proposals).length };
}

// The value proposition in one call, placed by the never-overwrite rule.
// Shared by the Idé fill (on request) and Uppstart's fill (#326).
export async function fillValueProposition(
  client: Anthropic,
  p: { projectId: string; projectSlug: string; mode: AiMode; context: string },
): Promise<{ written: number; proposed: number }> {
  const raw = await callTool(client, { system: VALUE_PROPOSITION_SYSTEM_PROMPT, tool: VALUE_PROPOSITION_TOOL, content: p.context, tier: "fast" });
  const proposals = coerceProposals(raw, VALUE_PROPOSITION_FIELDS);
  const { written } = await applyCanvas(p.projectId, p.projectSlug, "valueProposition", proposals, p.mode);
  return { written, proposed: Object.keys(proposals).length };
}

// The AI wrote this step's work: GoodTribes becomes the assignee of its
// cards, waiting in Review (#200). The step itself isn't ticked (#271) — it
// is done when a lead approves the card (moveKanbanCard →
// markStepDoneIfCardsDone) or clicks "Klar", not the moment the AI finishes.
async function markDone(projectSlug: string, itemKey: string) {
  await creditAiForStep(projectSlug, itemKey);
}

// ─── The background fill ────────────────────────────────────────────────────

export type IdeaFillParams = {
  dreamId: string;
  projectId: string;
  projectSlug: string;
  mode: AiMode;
  transcript: string;
  // The initiativtagare — checklist items are ticked in their name.
  userId: string;
  // Retry: run only these sections (default: all four).
  only?: FillSection[];
  // Set by runIdeaFill when it was asked for some sections only (a retry).
  // The job runner always passes `only`, so this is what tells a retry apart.
  retry?: boolean;
};

// Runs after the project exists, in the background (fire-and-forget from
// the server action — this app is a persistent Node server). Each section
// is independent: one failing leaves the others, and the overview page
// shows it as failed with a way to do it by hand. AGENT fills everything
// AI can do in phase 1; ASSIST only produces suggestions next to the canvas
// fields and leaves research and the interview guide to the human.
// Not rate-limited per user: it's a single bounded batch per project
// (the conversation itself was rate-limited).
export async function runIdeaFill(p: IdeaFillParams): Promise<void> {
  // Runs as a job (steg 9, #552): survives a restart, has a cap and can be
  // cancelled. The job stores these params and calls runIdeaFillJob.
  const sections: FillSection[] = p.only ?? IDEA_FILL_DEFAULT_SECTIONS;
  const started = await startAiJob({ kind: "idea", params: { ...p, sections, retry: !!p.only } });
  if (!started.ok) await Promise.all(sections.map((s) => setFillState(p.dreamId, s, "failed")));
}

export async function runIdeaFillJob(p: IdeaFillParams, jobId: string): Promise<void> {
  // The project's monthly AI budget applies (projectId); no per-user limit.
  const gate = await getAiClientFor({ task: "idea.fill", initiator: "BACKGROUND", jobId, kind: "assist", userId: null, projectId: p.projectId, language: "project" });
  // A retry can still ask for the value proposition or the impact model by name.
  const sections: FillSection[] = p.only ?? IDEA_FILL_DEFAULT_SECTIONS;
  const wanted = (section: FillSection) => sections.includes(section);
  if (!gate.ok) {
    await Promise.all(sections.map((s) => setFillState(p.dreamId, s, "failed")));
    return;
  }
  const client = gate.client;
  const project = await prisma.project.findUnique({ where: { id: p.projectId }, select: { title: true, summary: true, description: true, contentLocale: true } });
  const t = draftText(project?.contentLocale);
  const context =
    `Projekt: ${project?.title ?? ""}\nSammanfattning: ${project?.summary ?? ""}\nBeskrivning: ${(project?.description ?? "").replace(/<[^>]*>/g, " ")}\n\n` +
    `Drömsamtalet:\n${p.transcript}`;
  const agent = p.mode === "AGENT";

  const run = async (section: FillSection, work: () => Promise<void>) => {
    await setFillState(p.dreamId, section, "running");
    try {
      await work();
      await setFillState(p.dreamId, section, "done");
    } catch (err) {
      logger.error("idea-fill: section failed", { section, projectId: p.projectId, err: String(err) });
      await setFillState(p.dreamId, section, "failed");
    }
  };

  const aiUser = await getAgentUser("idea-developer");

  const leanCanvasDone = !wanted("leanCanvas") ? null : run("leanCanvas", async () => {
    const raw = await callTool(client, { system: LEAN_CANVAS_SYSTEM_PROMPT, tool: LEAN_CANVAS_TOOL, content: context });
    const { written } = await applyCanvas(p.projectId, p.projectSlug, "leanCanvas", coerceProposals(raw, LEAN_CANVAS_FIELDS), p.mode);
    if (written) await markDone(p.projectSlug, "lean_canvas_created");
  });

  // After the canvas, so the chain can start from its purpose and end in
  // its Impact block. Runs even if the canvas failed (then on the
  // conversation alone).
  const impactModelDone = !wanted("impactModel") ? null : (async () => {
    await leanCanvasDone;
    await run("impactModel", async () => {
      const { written } = await fillImpactModel(client, { ...p, context });
      if (written > 0) await creditAiForStep(p.projectSlug, "impact_model_created");
    });
  })();
  const valuePropositionDone = !wanted("valueProposition") ? null : run("valueProposition", async () => {
    const { written } = await fillValueProposition(client, { ...p, context });
    if (written) await markDone(p.projectSlug, "value_proposition_created");
  });

  await Promise.all([
    leanCanvasDone,
    impactModelDone,
    valuePropositionDone,
    !wanted("marketScan") ? null : agent
      ? run("marketScan", async () => {
          // After the canvas, so the search starts from it and links each
          // find to the field it speaks to (#207).
          await leanCanvasDone;
          const { runAndSaveMarketScan } = await import("@/lib/marketScan");
          const found = await runAndSaveMarketScan(client, p.projectSlug, `Drömsamtalet:\n${p.transcript}`);
          if (found > 0) {
            await markDone(p.projectSlug, "market_scan_partners");
          }
        })
      : setFillState(p.dreamId, "marketScan", "skipped"),
    !wanted("interviewGuide") ? null : agent
      ? (async () => {
          // After the canvas, value proposition and impact model: the guide's
          // questions test what they still only assume.
          await Promise.all([leanCanvasDone, impactModelDone, valuePropositionDone]);
          await run("interviewGuide", async () => {
            const exists = await prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: p.projectSlug, slug: "intervjuguide" } } });
            if (exists) return;
            const assumptions = await assumptionsForGuide(p.projectId, p.projectSlug, project?.contentLocale);
            const html = interviewGuideHtml(await callTool(client, { system: INTERVIEW_GUIDE_SYSTEM_PROMPT, tool: INTERVIEW_GUIDE_TOOL, content: `${context}\n\n${assumptions}` }), t);
            if (!html) throw new Error("no interview guide");
            const maxOrder = await prisma.wikiPage.aggregate({ where: { projectSlug: p.projectSlug }, _max: { order: true } });
            await prisma.wikiPage.create({
              data: {
                projectSlug: p.projectSlug,
                slug: "intervjuguide",
                title: t.titleInterviewGuide,
                content: html,
                order: (maxOrder._max.order ?? -1) + 1,
                createdById: aiUser.id,
              },
            });
          });
        })()
      : setFillState(p.dreamId, "interviewGuide", "skipped"),
  ]);

  // Kritikern goes last: it reviews the drafts the other sections produced.
  if (wanted("critique")) {
    if (agent) await run("critique", async () => void (await runCritique(p.projectId, null, jobId)));
    else await setFillState(p.dreamId, "critique", "skipped");
  }

  // Then on into Uppstart, from what Idé just drafted (#723). Its own job,
  // so a failure there never marks Idé as failed. Imported here, not at the
  // top: uppstartFill imports this module.
  try {
    const { prefillUppstartFromIdea } = await import("@/lib/uppstartFill");
    await prefillUppstartFromIdea({ projectId: p.projectId, projectSlug: p.projectSlug, userId: p.userId, ideaMode: p.mode, retry: p.retry !== false });
  } catch (err) {
    logger.error("idea-fill: could not start the Uppstart prefill", { projectId: p.projectId, err: String(err) });
  }
}
