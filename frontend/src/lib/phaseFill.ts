import type Anthropic from "@anthropic-ai/sdk";
import { wrapUntrusted } from "@/lib/untrusted";
import type { Prisma, ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cardPhaseFor, isStepOf } from "@/lib/phaseWork";
import { logger } from "@/lib/logger";
import { getAiClientFor } from "@/lib/aiMode";
import { getAgentUser } from "@/lib/aiAgents";
import { escapeHtml } from "@/lib/renderBody";
import { draftText, type DraftText } from "@/lib/aiLanguage";
import { TASK_MODEL, type AiModelTier } from "@/lib/aiModels";
import { AsyncLocalStorage } from "node:async_hooks";
import { startAiJob } from "@/lib/aiJobs";
import type { AiJobKind } from "@/lib/aiJobRules";

// Shared status handling for the AI's background drafting on a phase's
// one-page overview (Uppstart, Lansering, …), stored in PhaseFill as
// { <section>: "pending" | "running" | "done" | "failed" | "skipped" }.

export type PhaseFillState = "pending" | "running" | "done" | "failed" | "skipped";

const STATES: readonly string[] = ["pending", "running", "done", "failed", "skipped"];
// Since steg 9 (#552) a fill runs as a job, and the pages pass no updatedAt
// while the job is alive. Without a live job, a section still waiting can't
// be moving: after a short grace (the job is made just after the status) it
// shows as failed so the page stops waiting and offers a retry — same rule
// as the Idé fill.
const STALE_AFTER_MS = 60_000;
export function parsePhaseFillStatus<S extends string>(
  raw: unknown,
  sections: readonly S[],
  updatedAt?: Date,
  now = Date.now(),
): Partial<Record<S, PhaseFillState>> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const stale = updatedAt ? now - updatedAt.getTime() >= STALE_AFTER_MS : false;
  const out: Partial<Record<S, PhaseFillState>> = {};
  for (const s of sections) {
    const v = o[s];
    if (typeof v !== "string" || !STATES.includes(v)) continue;
    out[s] = stale && (v === "pending" || v === "running") ? "failed" : (v as PhaseFillState);
  }
  return out;
}

export function isPhaseFillInProgress(status: Partial<Record<string, PhaseFillState>>): boolean {
  return Object.values(status).some((s) => s === "pending" || s === "running");
}

// Atomic per-key update — sections run in parallel.
export async function setPhaseFillState(projectId: string, phase: ProjectPhase, section: string, state: PhaseFillState) {
  await prisma.$executeRaw`
    UPDATE "PhaseFill"
    SET "status" = "status" || jsonb_build_object(${section}::text, ${state}::text), "updatedAt" = NOW()
    WHERE "projectId" = ${projectId} AND "phase" = ${phase}::"ProjectPhase"`;
}

// Marks the given sections pending (keeping the others' state).
export async function markPhaseFillPending(projectId: string, phase: ProjectPhase, sections: readonly string[]) {
  const pending = Object.fromEntries(sections.map((s) => [s, "pending"])) as Prisma.InputJsonObject;
  const existing = await prisma.phaseFill.findUnique({ where: { projectId_phase: { projectId, phase } } });
  await prisma.phaseFill.upsert({
    where: { projectId_phase: { projectId, phase } },
    create: { projectId, phase, status: pending },
    update: { status: { ...((existing?.status as Prisma.JsonObject | null) ?? {}), ...pending } },
  });
}

// ─── Shared building blocks for the phase fills ─────────────────────────────

const MODEL = TASK_MODEL;

export function fillStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}
export function fillList(v: unknown, max: number): string[] {
  return Array.isArray(v) ? v.map(fillStr).filter(Boolean).slice(0, max) : [];
}
export function htmlList(items: string[]): string {
  return `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
}
// A wiki page from titled lists/paragraphs — every value escaped.
export function wikiHtml(sections: { heading: string; text?: string; items?: string[] }[], note: string): string {
  return [
    ...sections
      .filter((s) => s.text || s.items?.length)
      .map((s) => `<h2>${escapeHtml(s.heading)}</h2>${s.text ? `<p>${escapeHtml(s.text)}</p>` : ""}${s.items?.length ? htmlList(s.items) : ""}`),
    `<p><em>${escapeHtml(note)}</em></p>`,
  ].join("\n");
}

// Never overwrite: only the empty text fields get the draft.
export function emptyFieldsToWrite<F extends string>(
  fields: readonly F[],
  current: Partial<Record<F, string | null>> | null,
  draft: Partial<Record<F, string>>,
): Partial<Record<F, string>> {
  const out: Partial<Record<F, string>> = {};
  for (const f of fields) if (draft[f] && !current?.[f]?.trim()) out[f] = draft[f];
  return out;
}

// tier: a cheaper tier than the task's when the section holds up on it
// (as steg 11 did for Idé, #522); the gate never gives a dearer one.
export async function callFillTool(client: Anthropic, system: string, tool: Anthropic.Tool, content: string, tier?: AiModelTier): Promise<unknown> {
  const response = await client.messages.create(
    { model: tier ?? MODEL, max_tokens: 3000, system, tools: [tool], tool_choice: { type: "tool", name: tool.name }, messages: [{ role: "user", content: wrapUntrusted("projektets material", content) }] },
    { timeout: 90_000, maxRetries: 1 },
  );
  const toolUse = response.content.find((b) => b.type === "tool_use");
  return toolUse && toolUse.type === "tool_use" ? toolUse.input : null;
}

export async function wikiPageExists(projectSlug: string, slug: string): Promise<boolean> {
  return !!(await prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug, slug } }, select: { id: true } }));
}

export async function createWikiPage(projectSlug: string, slug: string, title: string, content: string, authorId: string) {
  const maxOrder = await prisma.wikiPage.aggregate({ where: { projectSlug }, _max: { order: true } });
  await prisma.wikiPage.create({ data: { projectSlug, slug, title, content, order: (maxOrder._max.order ?? -1) + 1, createdById: authorId } });
}

export async function markStepDone(projectId: string, phase: ProjectPhase, itemKey: string, userId: string) {
  await prisma.initiativeChecklistItem.upsert({
    where: { projectId_itemKey: { projectId, itemKey } },
    create: { projectId, phase, itemKey, completedAt: new Date(), completedById: userId },
    update: { completedAt: new Date(), completedById: userId },
  });
}

// Cards are tagged with the phase they're work for, and with a step when
// the AI tied one to it (only a step of that phase is kept).
export async function addAiCards(
  projectSlug: string,
  phase: ProjectPhase,
  cards: { title: string; description: string; stepKey?: string | null }[],
  authorId: string,
) {
  if (!cards.length) return;
  const maxOrder = await prisma.kanbanCard.aggregate({ where: { projectSlug, column: "TODO" }, _max: { order: true } });
  const start = (maxOrder._max.order ?? -1) + 1;
  await prisma.kanbanCard.createMany({
    data: cards.map((c, i) => ({
      projectSlug,
      title: c.title,
      description: c.description || null,
      column: "TODO",
      order: start + i,
      createdById: authorId,
      createdByAi: true,
      phase: cardPhaseFor(phase),
      stepKey: isStepOf(phase, c.stepKey) ? c.stepKey : null,
    })),
  });
}

// t = the fixed draft text (headings, titles) in the project's language.
export type PhaseFillWork = (ctx: { client: Anthropic; context: string; aiUserId: string; t: DraftText }) => Promise<void>;

// What a phase fill runs: built by each fill's start function
// (startUppstartFill, …) from the project. Closures, so a job stores the
// start function's params instead and rebuilds this after a restart
// (capturePhaseFill, lib/aiJobRunners.ts).
export type PhaseFillSpec<S extends string = string> = {
  projectId: string;
  phase: ProjectPhase;
  sections: readonly S[];
  buildContext: () => Promise<string>;
  work: Record<S, PhaseFillWork>;
};

// Runs a phase's sections in parallel: each one marks itself running, then
// done or failed (logged) — one failing never stops the others. Gated by
// the project's AI mode and monthly budget. Runs as a job (steg 9, #552):
// every call checks the job's cap and cancel first (lib/aiJobs.ts).
export async function runPhaseFill<S extends string>(p: PhaseFillSpec<S>, jobId: string): Promise<void> {
  const gate = await getAiClientFor({ task: "phase.fill", initiator: "BACKGROUND", jobId, kind: "assist", userId: null, projectId: p.projectId, phase: p.phase, language: "project" });
  if (!gate.ok) {
    await Promise.all(p.sections.map((s) => setPhaseFillState(p.projectId, p.phase, s, "failed")));
    return;
  }
  const [context, aiUser, lang] = await Promise.all([
    p.buildContext(),
    getAgentUser("strategist"),
    prisma.project.findUnique({ where: { id: p.projectId }, select: { contentLocale: true } }),
  ]);
  const t = draftText(lang?.contentLocale);
  await Promise.all(
    p.sections.map(async (section) => {
      await setPhaseFillState(p.projectId, p.phase, section, "running");
      try {
        await p.work[section]({ client: gate.client, context, aiUserId: aiUser.id, t });
        await setPhaseFillState(p.projectId, p.phase, section, "done");
      } catch (err) {
        logger.error("phase-fill: section failed", { phase: p.phase, section, projectId: p.projectId, err: String(err) });
        await setPhaseFillState(p.projectId, p.phase, section, "failed");
      }
    }),
  );
}

// While a job rebuilds its fill, startPhaseFill hands the spec over instead
// of starting another job.
const capture = new AsyncLocalStorage<{ spec?: PhaseFillSpec }>();

export async function capturePhaseFill(start: () => Promise<void>): Promise<PhaseFillSpec> {
  const box: { spec?: PhaseFillSpec } = {};
  await capture.run(box, start);
  if (!box.spec) throw new Error("phase fill: nothing to run");
  return box.spec;
}

// Marks the sections pending and starts them as a job. `job` is what the job
// needs to rebuild the fill after a restart: which fill, and the start
// function's own params. With the background brake on, nothing starts.
export async function startPhaseFill<S extends string>(
  p: PhaseFillSpec<S> & { job: { kind: AiJobKind; projectSlug: string; userId: string } },
): Promise<void> {
  const { job, ...spec } = p;
  const box = capture.getStore();
  if (box) {
    box.spec = spec as unknown as PhaseFillSpec;
    return;
  }
  await markPhaseFillPending(spec.projectId, spec.phase, spec.sections);
  const started = await startAiJob({
    kind: job.kind,
    params: { projectId: spec.projectId, projectSlug: job.projectSlug, userId: job.userId, sections: [...spec.sections] },
  });
  if (!started.ok) await Promise.all(spec.sections.map((s) => setPhaseFillState(spec.projectId, spec.phase, s, "failed")));
}
