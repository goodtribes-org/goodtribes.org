import type AnthropicSdk from "@anthropic-ai/sdk";
import type { AiCallOutcome } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { aiProvider } from "@/lib/anthropic";
import { getAiTask, type AiInitiator, type AiTaskKey } from "@/lib/aiTasks";
import type { AiCreditTarget } from "@/lib/aiCredits";

// AiCall, the AI log (AI-motorns plan steg 2, #497). One row per AI call and
// per refused request: what it cost, what it was for, who set it off. Never
// the prompt or the answer. Writing it is fire-and-forget and can never fail
// or slow down a call: an error is logged and the call goes on.

export type AiCallTarget = {
  task: AiTaskKey;
  initiator: AiInitiator;
  jobId?: string;
  projectId: string | null;
  userId: string | null;
};

// Which account a call was charged to (steg 5 added the pools). "coach" is
// only on rows from before steg 6 (#514), when the coach had a budget per person.
export type AiChargedTo = "project" | "intro-pool" | "platform-pool" | "coach" | "site";

const POOL_CHARGED_TO = { INTRO_POOL: "intro-pool", PLATFORM_POOL: "platform-pool" } as const;

export function chargedToFor(target: AiCreditTarget | null): AiChargedTo {
  if (target?.account === "PROJECT") return "project";
  if (target) return POOL_CHARGED_TO[target.account];
  return "site";
}

// What one person's calls of one task charged to one account since a moment,
// in micro-dollars: the coach's daily limit on the introduction pool (steg 6).
export async function spentSinceMicro(userId: string, task: AiTaskKey, chargedTo: AiChargedTo, since: Date): Promise<number> {
  const agg = await prisma.aiCall.aggregate({
    where: { userId, task, chargedTo, outcome: "OK", createdAt: { gte: since } },
    _sum: { costMicroUsd: true },
  });
  return agg._sum.costMicroUsd ?? 0;
}

// The token counts of a response, flattened for the row.
export function usageColumns(usage: AnthropicSdk.Usage | null | undefined) {
  return {
    inputTokens: usage?.input_tokens ?? 0,
    outputTokens: usage?.output_tokens ?? 0,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage?.cache_creation_input_tokens ?? 0,
    webSearches: usage?.server_tool_use?.web_search_requests ?? 0,
  };
}

type Row = {
  outcome: AiCallOutcome;
  model?: string | null;
  usage?: AnthropicSdk.Usage | null;
  costMicroUsd?: number;
  latencyMs?: number | null;
  blockReason?: string | null;
  chargedTo?: AiChargedTo | null;
  // Sent through the Message Batches API (#585).
  viaBatch?: boolean;
  // Who answered, when not the configured Claude provider: "azure" (#732).
  provider?: string;
};

/** Writes one AiCall row. Returns its id, or null when it couldn't be written. */
export async function recordAiCall(target: AiCallTarget, row: Row): Promise<string | null> {
  const task = getAiTask(target.task);
  try {
    const created = await prisma.aiCall.create({
      data: {
        projectId: target.projectId,
        userId: target.userId,
        task: target.task,
        feature: task.feature,
        initiator: target.initiator,
        jobId: target.jobId ?? null,
        agentRole: task.agentRole,
        provider: row.provider ?? aiProvider(),
        model: row.model ?? null,
        ...usageColumns(row.usage),
        costMicroUsd: Math.max(0, Math.ceil(row.costMicroUsd ?? 0)),
        latencyMs: row.latencyMs ?? null,
        outcome: row.outcome,
        blockReason: row.blockReason ?? null,
        chargedTo: row.chargedTo ?? null,
        viaBatch: row.viaBatch ?? false,
      },
      select: { id: true },
    });
    return created.id;
  } catch (err) {
    logger.error("ai call log: could not write", { task: target.task, outcome: row.outcome, err: String(err) });
    return null;
  }
}
