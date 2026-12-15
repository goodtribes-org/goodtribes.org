import type AnthropicSdk from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { redisPub } from "@/lib/redis";
import { logger } from "@/lib/logger";
import { RATE_LIMIT_TIMEOUT_MS, withTimeout } from "@/lib/rateLimit";
import { AI_TASKS } from "@/lib/aiTasks";
import { withRule } from "@/lib/untrusted";
import { AzureUnsupported, fromChatResponse, toChatRequest, type ChatResponse } from "@/lib/aiAzureFormat";
import { azureBlockReason, azureMonthStart, isAzureBackoffStatus, parseAzureConfig, type AzureConfig } from "@/lib/aiAzureRules";

// Azure as a second AI provider for chosen tasks (#732). The rules and the
// reasons for them are in lib/aiAzureRules.ts; the request translation in
// lib/aiAzureFormat.ts. Only lib/aiMode.ts's gate uses this: it asks
// azureRouteFor(task) and, when Azure may take the task, wraps the Claude
// client in withAzureFallback. Any call Azure can't or won't take goes to
// Claude, so a person never sees an Azure error.

export const AZURE_PROVIDER = "azure";

let warnedReason: string | null = null;

/** The Azure settings, or null while Azure isn't fully configured (the normal state). */
export function getAzureConfig(env: Record<string, string | undefined> = process.env): AzureConfig | null {
  const anySet = Object.keys(env).some((k) => k.startsWith("AZURE_AI_") && env[k]);
  if (!anySet) return null;
  const parsed = parseAzureConfig(env, Object.keys(AI_TASKS));
  if (parsed.ok) return parsed.config;
  // Half-configured: say so once, then keep using Claude.
  if (warnedReason !== parsed.reason) {
    warnedReason = parsed.reason;
    logger.warn("ai azure: not used, settings incomplete", { reason: parsed.reason });
  }
  return null;
}

// ─── What Azure has cost ────────────────────────────────────────────────────
// From the AiCall log, like the site's cap (steg 4), cached for a minute.
const SPEND_CACHE_SECONDS = 60;

async function azureSpendSince(since: Date, cacheKey: string): Promise<number> {
  try {
    const cached = await withTimeout(redisPub.get(cacheKey), RATE_LIMIT_TIMEOUT_MS);
    if (cached !== null && cached !== undefined) return Number(cached) || 0;
  } catch {
    // no cache — ask Postgres
  }
  const sum = await prisma.aiCall.aggregate({
    where: { provider: AZURE_PROVIDER, outcome: "OK", createdAt: { gte: since } },
    _sum: { costMicroUsd: true },
  });
  const total = sum._sum.costMicroUsd ?? 0;
  void withTimeout(redisPub.set(cacheKey, String(total), "EX", SPEND_CACHE_SECONDS), RATE_LIMIT_TIMEOUT_MS).catch(() => {});
  return total;
}

// ─── Backing off ────────────────────────────────────────────────────────────
// A 429 (the TPM quota) or an outage sends Azure's calls to Claude for a minute.
const BACKOFF_KEY = "ai:azure:backoff";
const BACKOFF_SECONDS = 60;

async function isBackingOff(): Promise<boolean> {
  try {
    return (await withTimeout(redisPub.exists(BACKOFF_KEY), RATE_LIMIT_TIMEOUT_MS)) === 1;
  } catch {
    return false;
  }
}

async function backOff(reason: string): Promise<void> {
  try {
    await withTimeout(redisPub.set(BACKOFF_KEY, reason, "EX", BACKOFF_SECONDS), RATE_LIMIT_TIMEOUT_MS);
  } catch {
    // Redis down: the next call finds out again
  }
}

/**
 * Azure's settings when this task may go to Azure right now, else null.
 * Fails closed: if the spend can't be read, the call goes to Claude.
 */
// ─── The stop (#736) ────────────────────────────────────────────────────────
// Flag ai-azure-stop: on = nothing goes to Azure. Read straight from the table
// with a short cache, like the background brake (lib/aiJobs.ts), so it works
// in after() and the sweep. Fails closed: if the flag can't be read, Azure
// isn't used.
const AZURE_STOP_FLAG = "ai-azure-stop";
let stopCache: { at: number; on: boolean } | null = null;
export async function isAzureStopped(): Promise<boolean> {
  if (stopCache && Date.now() - stopCache.at < 10_000) return stopCache.on;
  let on: boolean;
  try {
    const row = await prisma.featureFlag.findUnique({ where: { key: AZURE_STOP_FLAG }, select: { state: true } });
    on = !!row && row.state !== "OFF";
  } catch {
    on = true;
  }
  stopCache = { at: Date.now(), on };
  return on;
}
/** For tests and the cost watch: forget the cached stop state. */
export function resetAzureStopCache() {
  stopCache = null;
}

export async function azureRouteFor(task: string, now = new Date()): Promise<AzureConfig | null> {
  const config = getAzureConfig();
  if (!config || !config.tasks.has(task)) return null;
  if (await isAzureStopped()) return null;
  if (await isBackingOff()) return null;
  try {
    const month = now.toISOString().slice(0, 7);
    const [monthSpendMicroUsd, periodSpendMicroUsd] = await Promise.all([
      azureSpendSince(azureMonthStart(now), `ai:azure:spend:${month}`),
      azureSpendSince(config.creditStarts, `ai:azure:spend:period:${config.creditStarts.toISOString().slice(0, 10)}`),
    ]);
    const reason = azureBlockReason({ config, now, monthSpendMicroUsd, periodSpendMicroUsd });
    if (reason) {
      logger.info("ai azure: not used for this call", { task, reason });
      return null;
    }
    return config;
  } catch (err) {
    logger.warn("ai azure: could not read Azure's spend, using Claude", { err: String(err) });
    return null;
  }
}

// ─── The client ─────────────────────────────────────────────────────────────

class AzureHttpError extends Error {
  constructor(public status: number, body: string) {
    super(`Azure answered ${status}: ${body.slice(0, 300)}`);
    this.name = "AzureHttpError";
  }
}

const REQUEST_TIMEOUT_MS = 90_000;

async function callAzure(config: AzureConfig, params: AnthropicSdk.MessageCreateParams, signal?: AbortSignal | null): Promise<AnthropicSdk.Message> {
  // The prompt-injection rule (#291) every Claude client adds, added here too.
  const body = toChatRequest({ ...params, system: withRule(params.system) }, config.deployment);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const res = await fetch(`${config.endpoint}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", "api-key": config.apiKey },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!res.ok) throw new AzureHttpError(res.status, await res.text().catch(() => ""));
  return fromChatResponse((await res.json()) as ChatResponse, config.deployment);
}

/**
 * A client whose messages.create tries Azure first and falls back to the
 * Claude client: when Azure can't take the request (web search, images,
 * streaming …), on its quota or an outage, and on any other error. The Claude
 * client is the gate's own, so the fallback is metered and logged as usual.
 */
export function withAzureFallback(config: AzureConfig, claude: AnthropicSdk): AnthropicSdk {
  const create = claude.messages.create.bind(claude.messages) as (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) => Promise<unknown>;
  const messages = Object.create(claude.messages, {
    create: {
      value: async (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) => {
        try {
          return await callAzure(config, params, options?.signal);
        } catch (err) {
          if (err instanceof AzureUnsupported) return create(params, options);
          if (options?.signal?.aborted) throw err;
          if (err instanceof AzureHttpError && isAzureBackoffStatus(err.status)) await backOff(String(err.status));
          logger.warn("ai azure: call failed, using Claude", { err: String(err) });
          return create(params, options);
        }
      },
    },
  });
  return Object.create(claude, { messages: { value: messages } }) as AnthropicSdk;
}
