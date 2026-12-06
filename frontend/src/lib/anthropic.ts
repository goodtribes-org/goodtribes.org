import type AnthropicSdk from "@anthropic-ai/sdk";
import { withUntrustedContentRule } from "@/lib/untrusted";
import { redisPub } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMIT_TIMEOUT_MS, withTimeout } from "@/lib/rateLimit";
import { permanentAiFailure } from "@/lib/aiFailure";
import { logger } from "@/lib/logger";
import { withModelCompat } from "@/lib/aiModels";

// Which platform serves the Claude models. "anthropic" (default) is the
// first-party Claude API, keyed by ANTHROPIC_API_KEY. "vertex" is Claude on
// Google Cloud Vertex AI (paid from GoodTribes' Google Cloud credits), keyed
// by GOOGLE_VERTEX_PROJECT_ID plus a service account — see
// createAnthropicClient. Same models, same messages.create surface; the one
// thing Vertex lacks that we could use is the Batch API.
// "relay" (development only, lib/aiRelay.ts) hands every call to whoever
// answers files in AI_RELAY_DIR, so the AI flows can be tested without API
// credit.
export type AiProvider = "anthropic" | "vertex" | "relay";

export function aiProvider(): AiProvider {
  const p = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (p === "relay" && process.env.NODE_ENV === "development") return "relay";
  return p === "vertex" ? "vertex" : "anthropic";
}

// Every AI feature is gated on this and must degrade gracefully when it's
// unset (feature unavailable, never a crash) — see CLAUDE.md's AI features
// note. Centralized so a call site can't forget the check the way
// /api/maturity's report generation once did.
export function isAiEnabled(): boolean {
  const provider = aiProvider();
  if (provider === "relay") return true;
  return provider === "vertex" ? !!process.env.GOOGLE_VERTEX_PROJECT_ID : !!process.env.ANTHROPIC_API_KEY;
}

// Vertex names dated model snapshots with "@" ("claude-haiku-4-5@20251001")
// where the Claude API uses "-" ("claude-haiku-4-5-20251001"); undated IDs
// ("claude-sonnet-4-6") are the same on both. Call sites keep the Claude API
// spelling and this translates.
export function toVertexModelId(model: string): string {
  return model.replace(/^(claude-.+)-(\d{8})$/, "$1@$2");
}

function withVertexModelIds(client: AnthropicSdk): AnthropicSdk {
  const create = client.messages.create.bind(client.messages) as (
    params: AnthropicSdk.MessageCreateParams,
    options?: AnthropicSdk.RequestOptions,
  ) => unknown;
  const messages = Object.create(client.messages, {
    create: {
      value: (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) =>
        create({ ...params, model: toVertexModelId(params.model) }, options),
    },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}

// Credentials: GOOGLE_VERTEX_CREDENTIALS_JSON holds a service account key as
// JSON (how it reaches the pods from goodtribes-secret); without it the
// Google auth library's default lookup applies (GOOGLE_APPLICATION_CREDENTIALS,
// gcloud login locally, workload identity in-cluster).
async function createVertexClient(): Promise<AnthropicSdk> {
  const { AnthropicVertex } = await import("@anthropic-ai/vertex-sdk");
  const { GoogleAuth } = await import("google-auth-library");
  const json = process.env.GOOGLE_VERTEX_CREDENTIALS_JSON;
  const googleAuth = new GoogleAuth({
    scopes: "https://www.googleapis.com/auth/cloud-platform",
    ...(json ? { credentials: JSON.parse(json) } : {}),
  });
  const client = new AnthropicVertex({
    projectId: process.env.GOOGLE_VERTEX_PROJECT_ID,
    region: process.env.GOOGLE_VERTEX_REGION || "global",
    googleAuth,
  });
  // Only messages.create is used anywhere (checked when Vertex was added);
  // the Vertex client has no batches/models resources, hence the cast.
  return withVertexModelIds(client as unknown as AnthropicSdk);
}

// Every AI call spends real Anthropic API money, unlike the social actions
// rate-limited in socialActionGuard.ts — capped per hour rather than per
// minute, since a single automated/compromised account could otherwise run
// up unbounded spend with no signal until the bill arrives. Tightened from
// 20 to 10/hour 2026-09-29 while running on a capped Vertex AI credit
// balance (see CLAUDE.md's AI provider note) — still covers legitimate
// interactive use with room to spare, while bounding worst case per account
// harder during the capped-credit period.
const AI_RATE_LIMIT = 10;
const AI_RATE_LIMIT_WINDOW_SECONDS = 60 * 60;

export function checkAiRateLimit(userId: string): Promise<boolean> {
  return checkRateLimit(`rl:ai:${userId}`, AI_RATE_LIMIT, AI_RATE_LIMIT_WINDOW_SECONDS);
}

// A project's own AI money lives in lib/aiCredits.ts since #370 (a pot for
// the Idé phase, then credits a site admin grants) — durable in Postgres,
// not a 30-day Redis window. What stays here is the cap for the whole site.
const AI_PROJECT_CALL_WINDOW_SECONDS = 30 * 24 * 60 * 60;

// ─── The site's cap (#370) ──────────────────────────────────────────────────
// All AI on goodtribes.org together may cost at most what GoodTribes has in
// Claude API money: $140 a month (Niklas, 2026-11-28; AI_SITE_MONTHLY_BUDGET_USD).
// Every call is charged here (withSpendMetering), whoever it's for. At 95 %
// AI is paused for the rest of the calendar month: getAiClientFor and the
// AI entry points then behave exactly as during an outage
// (isAiTemporarilyUnavailable), so features hide calmly instead of failing
// mid-call when Anthropic's own limit is hit. A run started below the line
// may finish, which is what the 5 % is for. The month's sum is read from the
// AiCall log (steg 4, #501) with the Redis counter as a floor; only when both
// Postgres and Redis are down does it fail open — Anthropic Console's monthly
// limit is the last guard.
const DEFAULT_SITE_BUDGET_USD = 140;
const SITE_PAUSE_AT = 0.95;
const SITE_SPEND_TTL_SECONDS = 40 * 24 * 60 * 60;

export function aiSiteMonthlyBudgetMicroUsd(): number {
  const n = Number(process.env.AI_SITE_MONTHLY_BUDGET_USD);
  return Math.round((Number.isFinite(n) && n > 0 ? n : DEFAULT_SITE_BUDGET_USD) * 1_000_000);
}

const siteSpendKey = (now = new Date()) => `ai:spend:site:${now.toISOString().slice(0, 7)}`;
const siteLogCacheKey = (now = new Date()) => `ai:spend:site-log:${now.toISOString().slice(0, 7)}`;
// How long the month's sum from the AiCall log is cached in Redis.
const SITE_LOG_CACHE_SECONDS = 60;

function monthStartUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// The month's spend in the AiCall log (AI-motorns plan steg 4, #501): the
// record of what was really charged, cached for a minute so the gate doesn't
// sum the month on every call. Null when neither the cache nor Postgres answers.
async function getAiSiteSpendFromLog(): Promise<number | null> {
  try {
    const cached = await withTimeout(redisPub.get(siteLogCacheKey()), RATE_LIMIT_TIMEOUT_MS);
    if (cached !== null && cached !== undefined) return Number(cached) || 0;
  } catch {
    // no cache — ask Postgres
  }
  try {
    const sum = await prisma.aiCall.aggregate({ where: { createdAt: { gte: monthStartUtc() } }, _sum: { costMicroUsd: true } });
    const total = sum._sum.costMicroUsd ?? 0;
    void withTimeout(redisPub.set(siteLogCacheKey(), String(total), "EX", SITE_LOG_CACHE_SECONDS), RATE_LIMIT_TIMEOUT_MS).catch(() => {});
    return total;
  } catch (err) {
    logger.warn("ai site cap: could not sum the AiCall log", { err: String(err) });
    return null;
  }
}

async function getAiSiteSpendCounter(): Promise<number> {
  try {
    return Number(await withTimeout(redisPub.get(siteSpendKey()), RATE_LIMIT_TIMEOUT_MS)) || 0;
  } catch {
    return 0;
  }
}

// The month's spend: the AiCall log is the truth, the Redis counter covers
// what the log can't yet show (a call whose row is still being written, the
// minute the log's sum is cached, and spend before the log began on
// 2026-12-06). The higher of the two counts, so a missing or emptied Redis
// key no longer reads as nothing spent.
export async function getAiSiteSpend(): Promise<number> {
  const [fromLog, counter] = await Promise.all([getAiSiteSpendFromLog(), getAiSiteSpendCounter()]);
  return Math.max(fromLog ?? 0, counter);
}

export async function recordAiSiteSpend(microUsd: number): Promise<void> {
  if (microUsd <= 0) return;
  try {
    await withTimeout(
      (async () => {
        const key = siteSpendKey();
        const total = await redisPub.incrby(key, Math.ceil(microUsd));
        if (total === Math.ceil(microUsd)) await redisPub.expire(key, SITE_SPEND_TTL_SECONDS);
      })(),
      RATE_LIMIT_TIMEOUT_MS,
    );
  } catch {
    // fail open — a lost charge only makes the cap slightly generous
  }
}

export async function isAiSitePaused(): Promise<boolean> {
  return (await getAiSiteSpend()) >= aiSiteMonthlyBudgetMicroUsd() * SITE_PAUSE_AT;
}

/** For site admin: share of this month's cap used, and whether AI is paused. Percent only, never dollars. */
export async function getAiSiteStatus(): Promise<{ usedPct: number; paused: boolean; pauseAtPct: number }> {
  const spend = await getAiSiteSpend();
  const budget = aiSiteMonthlyBudgetMicroUsd();
  return { usedPct: Math.min(100, Math.round((spend / budget) * 100)), paused: spend >= budget * SITE_PAUSE_AT, pauseAtPct: SITE_PAUSE_AT * 100 };
}

// ─── Coachen's budget per person (#367) ─────────────────────────────────────
// The coach coaches a person, not a project, so its calls can't be charged to
// a project's credits. Each person gets their own monthly coach budget (30-day
// window, same cost weighting); every coach call also counts against the
// site's cap above. Default $1/month, tunable via AI_COACH_MONTHLY_BUDGET_USD
// — the amount is Niklas's decision (flagged in the PR).
const DEFAULT_COACH_BUDGET_USD = 1;
const COACH_BUDGET_WINDOW_SECONDS = 30 * 24 * 60 * 60;
const coachSpendKey = (userId: string) => `ai:spend:coach:${userId}`;

export function aiCoachMonthlyBudgetMicroUsd(): number {
  const n = Number(process.env.AI_COACH_MONTHLY_BUDGET_USD);
  return Math.round((Number.isFinite(n) && n > 0 ? n : DEFAULT_COACH_BUDGET_USD) * 1_000_000);
}

export async function checkAiCoachBudget(userId: string): Promise<boolean> {
  try {
    return (Number(await withTimeout(redisPub.get(coachSpendKey(userId)), RATE_LIMIT_TIMEOUT_MS)) || 0) < aiCoachMonthlyBudgetMicroUsd();
  } catch {
    return true;
  }
}

export async function recordAiCoachSpend(userId: string, microUsd: number): Promise<void> {
  if (microUsd <= 0) return;
  try {
    await withTimeout(
      (async () => {
        const key = coachSpendKey(userId);
        const total = await redisPub.incrby(key, Math.ceil(microUsd));
        if (total === Math.ceil(microUsd)) await redisPub.expire(key, COACH_BUDGET_WINDOW_SECONDS);
      })(),
      RATE_LIMIT_TIMEOUT_MS,
    );
  } catch {
    // fail open
  }
}

// The old per-project call counter, kept only as a runaway-loop backstop
// (a bug firing thousands of tiny calls would barely dent a cost budget).
// Default 500 / 30 days — far above normal use. Tunable via
// AI_PROJECT_MONTHLY_LIMIT.
export function aiProjectMonthlyLimit(): number {
  const n = Number(process.env.AI_PROJECT_MONTHLY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 500;
}

export function checkAiProjectCallLimit(projectId: string): Promise<boolean> {
  return checkRateLimit(`rl:ai:project:${projectId}`, aiProjectMonthlyLimit(), AI_PROJECT_CALL_WINDOW_SECONDS);
}

// Prompt-caching helpers (2026-09-29), for call sites that resend a growing
// conversation history on every turn (aiThreadReply.ts, dreamReply.ts) — the
// single biggest remaining spend lever after the model/rate-limit trims
// done the same day (see CLAUDE.md's AI provider note), since those two
// currently re-pay for the whole prior conversation every single turn.
// Anthropic's "ephemeral" cache breakpoint lasts ~5 minutes and is a no-op
// (not an error) on a miss — safe to always attach, worst case is "no
// saving this time", never a broken response. Support is inherited from the
// base SDK's typed surface (the Vertex client's MessagesResource type is a
// direct Omit<> of the same Messages resource, see @anthropic-ai/vertex-sdk
// client.d.ts) rather than confirmed against a live Vertex call, since the
// quota needed to test that is still pending Google's review as of writing.
const CACHE_CONTROL: AnthropicSdk.CacheControlEphemeral = { type: "ephemeral" };

// A static system prompt, wrapped as a single cached block.
export function cachedSystemBlock(text: string): AnthropicSdk.TextBlockParam[] {
  return [{ type: "text", text, cache_control: CACHE_CONTROL }];
}

// Standard multi-turn caching pattern: mark the second-to-last message (the
// last message of everything BEFORE this turn's new final message) with a
// cache breakpoint. Next turn, that same prefix — now one message
// shorter than the full history — is still a cache hit, and a new
// breakpoint is set one message further along. No-ops (returns the
// messages unchanged) when there's nothing meaningful to cache yet, or
// when the target message isn't plain-string content already.
export function withCacheBreakpoint(messages: AnthropicSdk.MessageParam[]): AnthropicSdk.MessageParam[] {
  if (messages.length < 2) return messages;
  const i = messages.length - 2;
  const target = messages[i];
  if (typeof target.content !== "string") return messages;
  return messages.map((m, idx) =>
    idx === i
      ? { role: m.role, content: [{ type: "text", text: target.content as string, cache_control: CACHE_CONTROL }] }
      : m,
  );
}

// Returns null when the provider isn't configured (see isAiEnabled) instead
// of constructing a client that would throw on first use.
//
// Do NOT call this from feature code: every AI call must go through
// getAiClientFor() in lib/aiMode.ts, which also enforces the project's AI
// mode (AGENT/ASSIST/MANUAL) and the rate limit. __tests__/aiGate.test.ts
// fails if anything other than lib/aiMode.ts imports this.
// Every client gets the prompt-injection rule (#291, lib/untrusted.ts) added
// to its system prompt, whichever provider serves it.
export async function createAnthropicClient(): Promise<AnthropicSdk | null> {
  if (!isAiEnabled()) return null;
  // withModelCompat (#372) adapts each call to the model it goes to: forced
  // tool use where the model rejects it, explicit effort, room for thinking.
  if (aiProvider() === "relay") return withUntrustedContentRule(withModelCompat((await import("@/lib/aiRelay")).createRelayClient()));
  if (aiProvider() === "vertex") return withUntrustedContentRule(withModelCompat(withOutageBreaker(await createVertexClient())));
  const Anthropic = (await import("@anthropic-ai/sdk")).default;
  return withUntrustedContentRule(withModelCompat(withOutageBreaker(new Anthropic())));
}

// ─── Configured but not working ─────────────────────────────────────────────
// isAiEnabled() can only see that a key or a Vertex project is set, not that
// it works. When a call fails in a way retrying won't fix (permanentAiFailure:
// bad key, no Google credentials, no credit …) the AI is switched off for
// AI_OUTAGE_SECONDS: getAiClientFor and isAiProjectStartAvailable then act
// as if AI weren't configured, so entry points hide and features say "inte
// tillgänglig" once, instead of every message ending in "Något gick fel".
// After the window the next call tries again. Fails open on a Redis outage,
// like the rate limits.
const AI_OUTAGE_KEY = "ai:unavailable";
const AI_OUTAGE_SECONDS = 10 * 60;

export async function isAiTemporarilyUnavailable(): Promise<boolean> {
  // The site's monthly cap (#370) pauses AI the same calm way an outage does.
  if (await isAiSitePaused()) return true;
  try {
    return (await withTimeout(redisPub.exists(AI_OUTAGE_KEY), RATE_LIMIT_TIMEOUT_MS)) === 1;
  } catch {
    return false;
  }
}

async function markAiUnavailable(reason: string): Promise<void> {
  logger.error("ai unavailable: switching AI features off for a while", { reason, seconds: AI_OUTAGE_SECONDS, provider: aiProvider() });
  try {
    await withTimeout(redisPub.set(AI_OUTAGE_KEY, reason, "EX", AI_OUTAGE_SECONDS), RATE_LIMIT_TIMEOUT_MS);
  } catch {
    // Redis down: nothing to remember it in; the next call finds out again.
  }
}

function withOutageBreaker(client: AnthropicSdk): AnthropicSdk {
  const create = client.messages.create.bind(client.messages) as (...args: unknown[]) => Promise<unknown>;
  const messages = Object.create(client.messages, {
    create: {
      value: (...args: unknown[]) =>
        create(...args).catch(async (err: unknown) => {
          const reason = permanentAiFailure(err);
          if (reason) await markAiUnavailable(reason);
          throw err;
        }),
    },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}
