import type AnthropicSdk from "@anthropic-ai/sdk";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { aiProvider } from "@/lib/anthropic";
import { getAiClientFor, prepareAiBatchCall, type AiGateBlockReason, type AiGateRequest } from "@/lib/aiMode";
import { getAiTask } from "@/lib/aiTasks";
import { logger } from "@/lib/logger";

// Batch-kön (#585). AI work nobody waits for (the background agents'
// summaries and card suggestions) goes through Anthropic's Message Batches
// API at half the price; the answer usually comes within the hour, at most a
// day. runOrQueue either queues the call (task batchable, flag ai-batch on,
// Anthropic's own API) or makes it at once as before. Either way the same
// continuation (a batch handler) handles the answer, so the result in the
// project is the same. The sweep (lib/aiBatchSweep.ts, run by
// /api/cron/process-outbox) sends, collects, charges and continues.
//
// A queued request passed every check of the gate when it was queued (mode,
// brake, credits, limits) and is charged when its answer comes, at the batch
// price. The project works fully without the queue (riktlinje 6): nothing
// waits on it but the suggestion it will make.

// The continuations a batched answer can run (lib/aiBatchHandlers.ts).
export const AI_BATCH_HANDLER_NAMES = ["agent.summary", "agent.next-cards"] as const;
export type AiBatchHandlerName = (typeof AI_BATCH_HANDLER_NAMES)[number];

export type AiBatchPayload = Prisma.InputJsonObject;
/** A continuation: what to do with the answer. Returns how many things it made. */
export type AiBatchHandler<P extends AiBatchPayload> = (message: AnthropicSdk.Message, payload: P) => Promise<number>;

const BATCH_FLAG = "ai-batch";
let flagCache: { at: number; on: boolean } | null = null;

/** Batch is on: the flag, and a provider that has the Message Batches API. */
export async function isAiBatchOn(): Promise<boolean> {
  if (aiProvider() !== "anthropic") return false;
  if (flagCache && Date.now() - flagCache.at < 10_000) return flagCache.on;
  const row = await prisma.featureFlag.findUnique({ where: { key: BATCH_FLAG }, select: { state: true } }).catch(() => null);
  flagCache = { at: Date.now(), on: row?.state === "ON" };
  return flagCache.on;
}
/** For tests: forget the cached flag. */
export function resetAiBatchFlagCache() {
  flagCache = null;
}

export type RunOrQueueResult =
  | { status: "queued"; id: string }
  | { status: "done"; made: number }
  | { status: "blocked"; reason: AiGateBlockReason }
  | { status: "failed"; error: string };

/**
 * Queue the call for the next batch, or make it now. The handler runs on the
 * answer either way: now, or when the sweep collects the batch.
 */
export async function runOrQueue<P extends AiBatchPayload>(
  req: AiGateRequest,
  params: AnthropicSdk.MessageCreateParamsNonStreaming,
  handler: { name: AiBatchHandlerName; run: AiBatchHandler<P> },
  payload: P,
  options?: AnthropicSdk.RequestOptions,
): Promise<RunOrQueueResult> {
  // A person waiting for the answer never goes through the queue.
  if (getAiTask(req.task).batchable && req.initiator !== "USER" && (await isAiBatchOn())) {
    const prepared = await prepareAiBatchCall(req, params);
    if (!prepared.ok) return { status: "blocked", reason: prepared.reason };
    const row = await prisma.aiBatchRequest.create({
      data: {
        task: req.task,
        initiator: req.initiator,
        jobId: req.jobId ?? null,
        projectId: req.projectId,
        userId: req.userId,
        chargeTarget: prepared.target as Prisma.InputJsonObject,
        params: prepared.params as unknown as Prisma.InputJsonObject,
        handler: handler.name,
        payload,
      },
      select: { id: true },
    });
    logger.info("ai batch: queued", { id: row.id, task: req.task, handler: handler.name, projectId: req.projectId });
    return { status: "queued", id: row.id };
  }

  const gate = await getAiClientFor(req);
  if (!gate.ok) return { status: "blocked", reason: gate.reason };
  try {
    const message = await gate.client.messages.create(params, options);
    return { status: "done", made: await handler.run(message, payload) };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error("ai call failed", { task: req.task, handler: handler.name, projectId: req.projectId, error });
    return { status: "failed", error };
  }
}

/** Whether a request for this project and continuation is waiting for its answer. */
export async function hasPendingAiBatch(projectId: string, handler: AiBatchHandlerName): Promise<boolean> {
  const n = await prisma.aiBatchRequest.count({ where: { projectId, handler, status: { in: ["QUEUED", "SUBMITTED", "HANDLING"] } } });
  return n > 0;
}

/** Send a failed request again with the next batch. Never one that was handled. */
export async function retryAiBatchRequest(id: string): Promise<boolean> {
  const r = await prisma.aiBatchRequest.updateMany({
    where: { id, status: "FAILED", aiCallId: null },
    data: { status: "QUEUED", attempts: 0, batchId: null, resultType: null, lastError: null, finishedAt: null },
  });
  return r.count > 0;
}
