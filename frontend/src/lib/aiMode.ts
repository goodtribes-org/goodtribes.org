import type AnthropicSdk from "@anthropic-ai/sdk";
import type { AiMode, ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  checkAiProjectCallLimit,
  checkAiRateLimit,
  peekAiRateLimit,
  createAnthropicClient,
  createAnthropicBatchClient,
  isAiEnabled,
  isAiTemporarilyUnavailable,
  recordAiSiteSpend,
} from "@/lib/anthropic";
import { hasCreditsFor, recordCreditSpend, type AiCreditTarget, type AiPoolAccount } from "@/lib/aiCredits";
import { chargeTarget } from "@/lib/aiCharge";
import { costMicroUsd } from "@/lib/aiCost";
import { logger } from "@/lib/logger";
import { normalizeContentLocale, withLanguageClient, withOutputLanguage, type ContentLocale } from "@/lib/aiLanguage";
import { isKnownAiToolKey, type AiToolKey } from "@/lib/aiToolKeys";
import { toDisplayPhase } from "@/lib/projectPhase";
import { getAiTask, isInitiatorAllowed, modelTierForTask, type AiInitiator, type AiModelTier, type AiTaskKey } from "@/lib/aiTasks";
import { adaptParams, modelForTier, resolveTier, withTierModel } from "@/lib/aiModels";
import { chargedToFor, recordAiCall, spentSinceMicro } from "@/lib/aiCallLog";
import { coachDailyLimitMicroUsd, stockholmDayStart } from "@/lib/coachCharge";
import { checkAiLimits, type AiLimitReason } from "@/lib/aiLimits";
import { isScopedTask, withScopeClient, withScopeRule } from "@/lib/aiScope";
import { withRule } from "@/lib/untrusted";
import { isBackgroundPaused, withJobGuard } from "@/lib/aiJobs";
import { AZURE_PROVIDER, azureRouteFor, withAzureFallback } from "@/lib/aiAzure";

// ─── What a call site is ────────────────────────────────────────────────────

// Every AI call belongs to a feature. The AiToolKey ones are user-visible
// tools with their own ToolAiPreference; the rest are AI steps that have no
// separate tool setting and only follow the step/phase/project levels.
export type AiFeature =
  | AiToolKey
  | "project-plan"
  | "translation"
  | "dream-conversation"
  | "canvas-review"
  | "impact-model"
  | "critique"
  | "first-tasks"
  // Utlysningar (#343): a site admin's "Föreslå med AI" on an imported call.
  | "funding-calls"
  // Coachen (#367): the personal coach. Since steg 6 (#514) charged to the
  // page's project or the introduction pool (lib/coachCharge.ts).
  | "coach"
  // Coachens erbjudanden på Arbetsytan (#435 del 3): charged to the project's credits.
  | "coach-offers"
  // "Gör ett utkast" of a project update (#469): charged to the project's credits.
  | "project-update"
  // Möten (#483): decisions and cards suggested from a meeting's notes, charged to the project's credits.
  | "meeting-notes";

// What kind of help the call gives, which decides which modes allow it:
//   "agent"  — AI performs the work and writes a result (a card run, a
//              drafted application, an auto-generated plan). Only in AGENT.
//   "assist" — AI helps a human who asked (a suggestion, an estimate, a
//              reply, a review). In AGENT and ASSIST.
// MANUAL allows neither — no AI call is ever made.
export type AiCallKind = "agent" | "assist";

export function isAiCallAllowed(mode: AiMode, kind: AiCallKind): boolean {
  if (mode === "AGENT") return true;
  if (mode === "ASSIST") return kind === "assist";
  return false;
}

// ─── Resolving the mode ─────────────────────────────────────────────────────

// Tools whose ToolAiPreference row already gated them before AI modes
// existed. In a legacy project (Project.aiMode = NULL) only these honour
// their row, and default to "not agent" without one — exactly the old
// behaviour. Every other tool ran unconditionally, so it keeps doing so.
const LEGACY_TOOL_GATED: ReadonlySet<AiFeature> = new Set<AiFeature>(["kanban-agent", "funding-applications"]);

export type AiModeLevels = {
  step?: AiMode | null;
  tool?: AiMode | null;
  phase?: AiMode | null;
  project?: AiMode | null;
};

export type ResolvedAiMode = {
  mode: AiMode;
  // Which level decided — used by the UI to show an inherited mode dimmed
  // and an explicitly chosen one highlighted.
  source: "step" | "tool" | "phase" | "project" | "legacy";
};

// Pure resolution: the most specific explicitly-set level wins, in the order
// step → tool → phase → project. With nothing set, a legacy project (no
// project mode) falls back to what the feature did before AI modes existed.
export function resolveAiModeFrom(levels: AiModeLevels, feature: AiFeature): ResolvedAiMode {
  const isLegacyProject = !levels.project;

  if (levels.step) return { mode: levels.step, source: "step" };
  // A legacy project only ever honoured tool rows for the tools that read
  // them; stray rows for other tools (the settings panel listed them all)
  // never changed anything before, so they don't start to now.
  if (levels.tool && (!isLegacyProject || LEGACY_TOOL_GATED.has(feature))) {
    return { mode: levels.tool, source: "tool" };
  }
  if (levels.phase) return { mode: levels.phase, source: "phase" };
  if (levels.project) return { mode: levels.project, source: "project" };

  // Legacy default: previously-gated tools ran only with an explicit AGENT
  // row (ASSIST blocks agent-kind calls, keeps assist-kind ones working);
  // everything else simply ran.
  return { mode: LEGACY_TOOL_GATED.has(feature) ? "ASSIST" : "AGENT", source: "legacy" };
}

export type AiModeContext = {
  projectId: string;
  feature: AiFeature;
  // A guide/checklist step (InitiativeChecklistItem itemKey), when the call
  // belongs to one.
  stepKey?: string;
  // Defaults to the project's current phase.
  phase?: ProjectPhase;
};

// Reads all levels for one call in a single round of queries.
export async function resolveAiMode(ctx: AiModeContext): Promise<ResolvedAiMode> {
  const project = await prisma.project.findUnique({
    where: { id: ctx.projectId },
    select: { aiMode: true, phase: true },
  });
  if (!project) return { mode: "MANUAL", source: "project" };

  const phase = toDisplayPhase(ctx.phase ?? project.phase);
  const [phaseRow, stepRow, toolRow] = await Promise.all([
    prisma.projectPhaseAiSetting.findUnique({
      where: { projectId_phase: { projectId: ctx.projectId, phase } },
      select: { aiMode: true },
    }),
    ctx.stepKey
      ? prisma.projectStepAiSetting.findUnique({
          where: { projectId_stepKey: { projectId: ctx.projectId, stepKey: ctx.stepKey } },
          select: { aiMode: true },
        })
      : null,
    isKnownAiToolKey(ctx.feature)
      ? prisma.toolAiPreference.findUnique({
          where: { projectId_toolKey: { projectId: ctx.projectId, toolKey: ctx.feature } },
          select: { aiMode: true },
        })
      : null,
  ]);

  return resolveAiModeFrom(
    { step: stepRow?.aiMode, tool: toolRow?.aiMode, phase: phaseRow?.aiMode, project: project.aiMode },
    ctx.feature,
  );
}

// ─── The gate ───────────────────────────────────────────────────────────────

// Who set the call off: a person, a job a person started, or an agent. A
// background job or agent run must name itself (steg 9, #552): the jobId is
// how the log sums a job's cost, and an AiJob's cap and cancel are checked
// before each of its calls.
type AiGateInitiator = { initiator: "USER"; jobId?: string } | { initiator: "BACKGROUND" | "AGENT"; jobId: string };

export type AiGateRequest = AiGateInitiator & {
  // What the call is for (lib/aiTasks.ts). The task's feature decides the
  // mode and tool settings, exactly as `feature` did before steg 1 (#495).
  task: AiTaskKey;
  kind: AiCallKind;
  // Rate-limited per user. null only for system jobs (crons) that have no
  // user and are bounded by their own schedule.
  userId: string | null;
  // null for AI calls that don't belong to a project yet (idea feed SDG
  // suggestions, Idéverkstaden threads) — those only
  // need AI to be configured.
  projectId: string | null;
  stepKey?: string;
  phase?: ProjectPhase;
  // Overrides the account the task's payer gives (lib/aiCharge.ts). Only the
  // coach uses it (steg 6, #514): lib/coachCharge.ts picks the account.
  chargeTo?: AiCreditTarget;
  // The person's own daily limit on this account applies (the coach outside a
  // project of theirs). Requires userId.
  dailyLimit?: boolean;
  // Write in this language: "project" = the project's content language
  // (Project.contentLocale), or an explicit locale. Omitted = no language
  // rule (e.g. translation, where the prompt names the target language).
  language?: "project" | string;
  // Only asks whether a call would be let through, before the real call asks
  // again (Drömguiden, steg 12): it doesn't take a place in the person's
  // hourly limit (#571).
  probe?: boolean;
};

// daily_limit: one person's daily limit on the introduction pool (the coach, steg 6).
// person_share, background_share, intro_person_month: the limits within an
// account (steg 8, lib/aiLimits.ts).
// paused: the background brake (flag ai-background-stop, steg 9) stops jobs and agents.
export type AiGateBlockReason = "not_configured" | "mode" | "rate_limited" | "budget_exceeded" | "daily_limit" | "paused" | AiLimitReason;

// The reasons call sites with their own error types handle. daily_limit
// (only the coach asks for one) reads as rate_limited, and the limits within
// an account (steg 8) as budget_exceeded.
export type AiGateCommonReason = Exclude<AiGateBlockReason, "daily_limit" | "paused" | AiLimitReason>;
export function commonGateReason(reason: AiGateBlockReason): AiGateCommonReason {
  if (reason === "paused") return "not_configured";
  if (reason === "daily_limit") return "rate_limited";
  if (reason === "person_share" || reason === "background_share" || reason === "intro_person_month") return "budget_exceeded";
  return reason;
}

export type AiGateResult =
  // model: the model the task's calls go to (steg 10), for logs and tests;
  // call sites pass TASK_MODEL (or a cheaper tier) and the client resolves it.
  | { ok: true; client: AnthropicSdk; mode: AiMode; model: string }
  // pool: set when an empty pool (not a project's credits) refused the call.
  | { ok: false; reason: AiGateBlockReason; mode?: AiMode; pool?: AiPoolAccount };

// The ONLY way to get an Anthropic client (enforced by
// __tests__/aiGate.test.ts, which fails if anything else imports
// createAnthropicClient). Order matters: the mode check comes before the
// rate limits so a call blocked by MANUAL doesn't burn the user's quota or
// the project's monthly budget.
export async function getAiClientFor(req: AiGateRequest): Promise<AiGateResult> {
  const result = await gate(req);
  // A refused request is logged too (#497), so the log shows demand that the
  // modes, limits and budgets turned away. Fire-and-forget.
  if (!result.ok) {
    void recordAiCall(
      { task: req.task, initiator: req.initiator, jobId: req.jobId, projectId: req.projectId, userId: req.userId },
      { outcome: "BLOCKED", blockReason: result.reason },
    );
  }
  return result;
}

export function countsTowardHourlyLimit(req: { userId: string | null; initiator: string }): boolean {
  return !!req.userId && req.initiator === "USER";
}

// What the checks found when they let a request through: the mode, the
// account that pays, and the model tier.
type GatePass = { ok: true; mode: AiMode; target: AiCreditTarget; tier: AiModelTier };

async function gate(req: AiGateRequest): Promise<AiGateResult> {
  const pass = await checkGate(req);
  if (!pass.ok) return pass;
  const { mode, target, tier } = pass;
  const { feature } = getAiTask(req.task);
  const claudeClient = await createAnthropicClient();
  if (!claudeClient) return { ok: false, reason: "not_configured" };
  // A task listed for Azure (#732) goes there while Azure's caps allow it,
  // with Claude as the fallback for every call Azure can't or won't take.
  // Inside the metering, so whichever answered is charged and logged.
  const azure = await azureRouteFor(req.task);
  const rawClient = azure ? withAzureFallback(azure, claudeClient) : claudeClient;
  // The purpose rule for open conversations (steg 7) wraps outside the metering.
  const metered = withScopeClient(withSpendMetering(rawClient, { projectId: req.projectId, feature, task: req.task, initiator: req.initiator, jobId: req.jobId, userId: req.userId, chargeTarget: target }), req.task);
  // A job's cap, cancel and lease are checked before each of its calls (steg 9).
  const client = req.jobId ? withJobGuard(metered, req.jobId) : metered;
  // The model tier wraps outermost (steg 10), so everything further in sees
  // the real model ID.
  const model = modelForTier(tier);
  const locale = await gateLocale(req);
  if (!locale) return { ok: true, client: withTierModel(client, tier), mode, model };
  return { ok: true, client: withTierModel(withLanguageClient(client, locale), tier), mode, model };
}

// The language a request asks for, if any.
async function gateLocale(req: AiGateRequest): Promise<ContentLocale | null> {
  if (!req.language) return null;
  const locale =
    req.language === "project"
      ? req.projectId
        ? (await prisma.project.findUnique({ where: { id: req.projectId }, select: { contentLocale: true } }))?.contentLocale
        : undefined
      : req.language;
  return normalizeContentLocale(locale);
}

// Every check a request passes before any call is made: configured, the
// brake, the mode, the person's hourly limit, the account's balance and the
// limits within it. Shared by ordinary calls and the batch queue (#585).
async function checkGate(req: AiGateRequest): Promise<GatePass | Extract<AiGateResult, { ok: false }>> {
  if (!isAiEnabled() || (await isAiTemporarilyUnavailable())) return { ok: false, reason: "not_configured" };
  const { feature } = getAiTask(req.task);
  // A wrong initiator is a bug at the call site, not a reason to refuse help.
  if (!isInitiatorAllowed(req.task, req.initiator)) logger.warn("ai task called by unexpected initiator", { task: req.task, initiator: req.initiator });
  // The brake stops what runs on its own; what a person asks for goes on.
  if (req.initiator !== "USER" && (await isBackgroundPaused())) return { ok: false, reason: "paused" };

  let mode: AiMode = "AGENT";
  if (req.projectId) {
    ({ mode } = await resolveAiMode({
      projectId: req.projectId,
      feature,
      stepKey: req.stepKey,
      phase: req.phase,
    }));
    if (!isAiCallAllowed(mode, req.kind)) return { ok: false, reason: "mode", mode };
  }

  // The hourly limit guards against one person asking too much (#571): only
  // what they ask for themselves counts. Background jobs and agents run in
  // their name but have their own caps (steg 8 and 9).
  if (countsTowardHourlyLimit(req) && !(await (req.probe ? peekAiRateLimit(req.userId!) : checkAiRateLimit(req.userId!)))) return { ok: false, reason: "rate_limited", mode };
  // Which account pays (steg 5): the project, or a pool. The coach names its
  // own (steg 6).
  const target: AiCreditTarget = req.chargeTo ?? chargeTarget(req.task, req.projectId);
  if (req.dailyLimit && req.userId) {
    const spent = await spentSinceMicro(req.userId, req.task, chargedToFor(target), stockholmDayStart(new Date()));
    if (spent >= coachDailyLimitMicroUsd()) return { ok: false, reason: "daily_limit", mode };
  }
  const [withinBudget, withinCallLimit] = await Promise.all([
    hasCreditsFor(target),
    req.projectId ? checkAiProjectCallLimit(req.projectId) : true,
  ]);
  if (!withinCallLimit) return { ok: false, reason: "budget_exceeded", mode };
  if (!withinBudget) return { ok: false, reason: "budget_exceeded", mode, ...(target.account !== "PROJECT" ? { pool: target.account } : {}) };
  // The limits within the account (steg 8). After the balance check, which
  // also creates a new project's Idé pot — the base the shares are counted on.
  const limit = await checkAiLimits(target, req.initiator, req.userId);
  if (limit) return { ok: false, reason: limit, mode };
  return { ok: true, mode, target, tier: modelTierForTask(req.task) };
}

// ─── The batch queue (#585) ─────────────────────────────────────────────────

// A request for the batch queue: the same checks as an ordinary call, and the
// params exactly as the gate's client would send them (tier model, language,
// the purpose and untrusted-content rules, the model's own adaptations), so a
// batched answer is the answer the ordinary call would have got. A refusal is
// logged like getAiClientFor's. A batch request can't be asked again, so a
// model that answers in text instead of the required tool simply has no result.
export async function prepareAiBatchCall(
  req: AiGateRequest,
  params: AnthropicSdk.MessageCreateParamsNonStreaming,
): Promise<{ ok: true; params: AnthropicSdk.MessageCreateParamsNonStreaming; target: AiCreditTarget } | Extract<AiGateResult, { ok: false }>> {
  const pass = await checkGate(req);
  if (!pass.ok) {
    void recordAiCall({ task: req.task, initiator: req.initiator, jobId: req.jobId, projectId: req.projectId, userId: req.userId }, { outcome: "BLOCKED", blockReason: pass.reason });
    return pass;
  }
  const locale = await gateLocale(req);
  let system = params.system;
  if (locale) system = withOutputLanguage(system, locale);
  if (isScopedTask(req.task)) system = withScopeRule(system);
  system = withRule(system);
  const model = modelForTier(resolveTier(params.model, pass.tier));
  // adaptParams has its own loose type for output_config; the result is a real request.
  type AdaptIn = Parameters<typeof adaptParams>[0];
  const adapted = adaptParams({ ...params, model, system } as AdaptIn).params as AnthropicSdk.MessageCreateParamsNonStreaming;
  return { ok: true, params: adapted, target: pass.target };
}

// The client that sends and reads batches: only Anthropic's own API has the
// Message Batches API (Vertex and the relay don't).
export function getAiBatchClient(): Promise<AnthropicSdk | null> {
  return createAnthropicBatchClient();
}

// Charges every messages.create's real cost to the project's AI credits
// (lib/aiCredits.ts, #370) and to the site's monthly cap, and logs it.
// Calls with no project (the idea feed, Drömguiden's follow-up) are charged
// to the site's cap only. One gate can serve
// many calls (runIdeaFill does every section and web search on one client),
// which is exactly why the charge happens here per call and not at the gate.
// Returns the SDK's own promise untouched (the charge hangs off a side
// .then), so nothing about the call changes for the caller. Only
// non-streaming messages.create is used in this app; a streamed response
// has no usage block and is simply not charged.
export type AiCallContext = {
  projectId: string | null;
  feature: AiFeature;
  task: AiTaskKey;
  initiator: AiInitiator;
  jobId?: string;
  userId: string | null;
  // The credit account to charge (steg 5); null charges only the site cap.
  // Left out: the project when there is one, as before steg 5.
  chargeTarget?: AiCreditTarget | null;
};

export function withSpendMetering(client: AnthropicSdk, ctx: AiCallContext): AnthropicSdk {
  const { projectId, feature } = ctx;
  const target: AiCreditTarget | null = ctx.chargeTarget !== undefined ? ctx.chargeTarget : projectId ? { account: "PROJECT", projectId } : null;
  const create = client.messages.create.bind(client.messages) as (
    params: AnthropicSdk.MessageCreateParams,
    options?: AnthropicSdk.RequestOptions,
  ) => Promise<unknown>;
  const messages = Object.create(client.messages, {
    create: {
      value: (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) => {
        const started = Date.now();
        const logTarget = { task: ctx.task, initiator: ctx.initiator, jobId: ctx.jobId, projectId, userId: ctx.userId };
        const chargedTo = chargedToFor(target);
        const result = create(params, options);
        result.then(
          (res) => {
            const usage = (res as { usage?: AnthropicSdk.Usage } | null)?.usage;
            const latencyMs = Date.now() - started;
            // An Azure answer (#732) names its own model ("azure:<deployment>").
            const answeredBy = (res as { model?: unknown } | null)?.model;
            const fromAzure = typeof answeredBy === "string" && answeredBy.startsWith("azure:");
            const model = fromAzure ? (answeredBy as string) : params.model;
            const provider = fromAzure ? AZURE_PROVIDER : undefined;
            if (!usage) {
              void recordAiCall(logTarget, { outcome: "OK", model, latencyMs, chargedTo: null, provider });
              return;
            }
            const cost = costMicroUsd(model, usage);
            logger.info("ai call", {
              task: ctx.task, initiator: ctx.initiator, jobId: ctx.jobId, feature, projectId, userId: ctx.userId, model,
              inputTokens: usage.input_tokens, outputTokens: usage.output_tokens, costMicroUsd: cost, provider,
            });
            // Azure has its own caps; the site's cap is the Claude money.
            if (!fromAzure) void recordAiSiteSpend(cost);
            // The log row first, so the account's SPEND row can point at it.
            // A failed log write still charges the account (the budget holds).
            void recordAiCall(logTarget, { outcome: "OK", model, usage, costMicroUsd: cost, latencyMs, chargedTo, provider }).then((aiCallId) => {
              if (target) return recordCreditSpend(target, cost, feature, aiCallId);
            });
          },
          // The caller handles the error; a failed call isn't charged, only logged.
          () => void recordAiCall(logTarget, { outcome: "FAILED", model: params.model, latencyMs: Date.now() - started }),
        );
        return result;
      },
    },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}

// Charges a queued request's answer (#585) the way withSpendMetering charges an
// ordinary one, at the batch price: the site's cap, the log row (marked
// viaBatch) and the account the request was queued for. Awaited, since the
// sweep runs the continuation right after. Returns the log row's id.
export async function chargeAiBatchResult(
  ctx: Omit<AiCallContext, "feature" | "chargeTarget"> & { chargeTarget: AiCreditTarget | null },
  model: string,
  usage: AnthropicSdk.Usage,
  // false: a queued request made as an ordinary call (the flag was turned off).
  opts: { batch?: boolean } = {},
): Promise<string | null> {
  const { feature } = getAiTask(ctx.task);
  const batch = opts.batch ?? true;
  const cost = costMicroUsd(model, usage, { batch });
  logger.info("ai call", {
    task: ctx.task, initiator: ctx.initiator, jobId: ctx.jobId, feature, projectId: ctx.projectId, userId: ctx.userId, model,
    inputTokens: usage.input_tokens, outputTokens: usage.output_tokens, costMicroUsd: cost, viaBatch: batch,
  });
  await recordAiSiteSpend(cost);
  const aiCallId = await recordAiCall(
    { task: ctx.task, initiator: ctx.initiator, jobId: ctx.jobId, projectId: ctx.projectId, userId: ctx.userId },
    { outcome: "OK", model, usage, costMicroUsd: cost, latencyMs: null, chargedTo: chargedToFor(ctx.chargeTarget), viaBatch: batch },
  );
  if (ctx.chargeTarget) await recordCreditSpend(ctx.chargeTarget, cost, feature, aiCallId);
  return aiCallId;
}

// Swedish user-facing message for a blocked call — same wording the call
// sites used before they went through the gate.
export function aiGateMessage(reason: AiGateBlockReason, pool?: AiPoolAccount): string {
  // Every message says which account ran out, and that the rest of the
  // project works as usual (steg 12, #524): AI is a tool in the project, never
  // a condition for it. An empty pool pauses its AI for the rest of the month.
  if (reason === "budget_exceeded" && pool === "INTRO_POOL")
    return "Introduktionens förslag är slut för den här månaden. Du kan fortsätta utan dem, eller starta ett projekt och använda dess krediter.";
  if (reason === "budget_exceeded" && pool === "PLATFORM_POOL") return "GoodTribes egna förslag är pausade resten av månaden.";
  switch (reason) {
    case "not_configured":
      // Not configured, the site's monthly cap, or an outage: the same to the person.
      return "Förslag och utkast är pausade en stund för hela GoodTribes. Allt annat fungerar som vanligt.";
    case "mode":
      return "Det här är avstängt i projektets inställningar.";
    case "rate_limited":
      return "Många förfrågningar just nu — försök igen om en stund.";
    case "budget_exceeded":
      return "Projektets krediter är slut för förslag och utkast. Allt annat i projektet fungerar som vanligt. Projektets ledare kan söka om fler i inställningarna.";
    case "daily_limit":
      return "Du har använt mycket i dag. Fortsätt i morgon.";
    case "paused":
      return "Det automatiska arbetet är pausat en stund för hela GoodTribes. Det ni gör själva fungerar som vanligt.";
    case "person_share":
      return "Du har använt din del av projektets krediter den här månaden. Andra i teamet kan fortsätta, och den som leder projektet kan söka om fler.";
    case "background_share":
      return "Det automatiska arbetet i projektet har nått sin gräns den här månaden. Det ni gör själva fungerar som vanligt.";
    case "intro_person_month":
      return "Du har använt mycket av introduktionen den här månaden. Starta ett projekt för att fortsätta, eller försök igen nästa månad.";
  }
}

// HTTP status matching each reason, for route handlers.
export function aiGateStatus(reason: AiGateBlockReason): number {
  switch (reason) {
    case "not_configured":
    case "paused":
      return 503;
    case "mode":
      return 403;
    case "rate_limited":
    case "daily_limit":
    case "person_share":
    case "background_share":
    case "intro_person_month":
    case "budget_exceeded":
      return 429;
  }
}

// ─── Settings as shown in the UI ────────────────────────────────────────────

export type DisplayPhase = Exclude<ProjectPhase, "SPRINT">;

export type ProjectAiSettings = {
  // NULL = a project from before AI modes; see resolveAiModeFrom's legacy default.
  projectMode: AiMode | null;
  aiProjectManager: boolean;
  phaseModes: Partial<Record<DisplayPhase, AiMode>>;
  stepModes: Record<string, AiMode>;
};

// Everything the settings page and the per-step pickers need, in one go.
export async function getProjectAiSettings(projectId: string): Promise<ProjectAiSettings | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      aiMode: true,
      aiProjectManager: true,
      phaseAiSettings: { select: { phase: true, aiMode: true } },
      stepAiSettings: { select: { stepKey: true, aiMode: true } },
    },
  });
  if (!project) return null;
  return {
    projectMode: project.aiMode,
    aiProjectManager: project.aiProjectManager,
    phaseModes: Object.fromEntries(project.phaseAiSettings.map((p) => [toDisplayPhase(p.phase), p.aiMode])),
    stepModes: Object.fromEntries(project.stepAiSettings.map((s) => [s.stepKey, s.aiMode])),
  };
}
