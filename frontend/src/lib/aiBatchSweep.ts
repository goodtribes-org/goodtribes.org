import type AnthropicSdk from "@anthropic-ai/sdk";
import type { AiBatchRequest } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { chargeAiBatchResult, getAiBatchClient } from "@/lib/aiMode";
import { recordAiCall } from "@/lib/aiCallLog";
import { isBackgroundPaused } from "@/lib/aiJobs";
import { isAiBatchOn } from "@/lib/aiBatch";
import { AI_BATCH_HANDLERS } from "@/lib/aiBatchHandlers";
import type { AiCreditTarget } from "@/lib/aiCredits";
import type { AiTaskKey } from "@/lib/aiTasks";
import { logger } from "@/lib/logger";
import { nextStatusAfterResult, AI_BATCH_MAX_ATTEMPTS, AI_BATCH_MAX_REQUESTS } from "@/lib/aiBatchRules";

// The batch queue's sweep (#585), run every 5 minutes by
// /api/cron/process-outbox. Three steps, each safe to run twice:
//   collect  batches that have ended: charge each answer at the batch price
//            and run its continuation; an errored or expired request goes
//            back in the queue (up to AI_BATCH_MAX_ATTEMPTS sends)
//   recover  a send that never got its batch id, or a continuation that never
//            finished, after a while
//   submit   the queue as one batch (the brake holds it; with the flag off or
//            no batch API the queue is made as ordinary calls)
// A request is claimed (SUBMITTED → HANDLING) before it's charged and
// continued, so two sweeps never charge or save the same answer twice.

const PENDING_PREFIX = "pending:";
const STALE_MS = 30 * 60 * 1000;

export type AiBatchSweepResult = { submitted: number; collected: number; failed: number; direct: number };

export async function processAiBatches(now = new Date()): Promise<AiBatchSweepResult> {
  const out: AiBatchSweepResult = { submitted: 0, collected: 0, failed: 0, direct: 0 };
  const client = await getAiBatchClient();
  if (client) await collect(client, out);
  await recover(now);
  if (await isBackgroundPaused()) return out;
  if (client && (await isAiBatchOn())) await submit(client, out);
  else await runDirectly(out);
  return out;
}

async function submit(client: AnthropicSdk, out: AiBatchSweepResult) {
  const rows = await prisma.aiBatchRequest.findMany({ where: { status: "QUEUED" }, orderBy: { createdAt: "asc" }, take: AI_BATCH_MAX_REQUESTS, select: { id: true, params: true } });
  if (rows.length === 0) return;
  const claim = `${PENDING_PREFIX}${crypto.randomUUID()}`;
  const taken = await prisma.aiBatchRequest.updateMany({
    where: { id: { in: rows.map((r) => r.id) }, status: "QUEUED" },
    data: { status: "SUBMITTED", batchId: claim, submittedAt: new Date(), attempts: { increment: 1 } },
  });
  if (taken.count === 0) return;
  const mine = await prisma.aiBatchRequest.findMany({ where: { batchId: claim }, select: { id: true, params: true } });
  try {
    const batch = await client.messages.batches.create({
      requests: mine.map((r) => ({ custom_id: r.id, params: r.params as unknown as AnthropicSdk.MessageCreateParamsNonStreaming })),
    });
    await prisma.aiBatchRequest.updateMany({ where: { batchId: claim }, data: { batchId: batch.id } });
    out.submitted += mine.length;
    logger.info("ai batch: submitted", { batchId: batch.id, requests: mine.length });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error("ai batch: submit failed", { requests: mine.length, error });
    // Back in the queue, unless they've been sent too many times.
    await prisma.aiBatchRequest.updateMany({ where: { batchId: claim, attempts: { lt: AI_BATCH_MAX_ATTEMPTS } }, data: { status: "QUEUED", batchId: null, lastError: error } });
    await prisma.aiBatchRequest.updateMany({ where: { batchId: claim }, data: { status: "FAILED", lastError: error, finishedAt: new Date() } });
  }
}

async function collect(client: AnthropicSdk, out: AiBatchSweepResult) {
  const open = await prisma.aiBatchRequest.findMany({
    where: { status: "SUBMITTED", batchId: { not: null }, NOT: { batchId: { startsWith: PENDING_PREFIX } } },
    distinct: ["batchId"],
    select: { batchId: true },
  });
  for (const { batchId } of open) {
    try {
      const batch = await client.messages.batches.retrieve(batchId!);
      if (batch.processing_status !== "ended") continue;
      for await (const line of await client.messages.batches.results(batchId!)) {
        const r = await handleResult(batchId!, line);
        if (r === "done") out.collected++;
        else if (r === "failed") out.failed++;
      }
      // A request the results didn't mention goes back in the queue.
      await prisma.aiBatchRequest.updateMany({ where: { batchId, status: "SUBMITTED" }, data: { status: "QUEUED", batchId: null, lastError: "missing from the batch's results" } });
    } catch (err) {
      logger.error("ai batch: collect failed", { batchId, error: err instanceof Error ? err.message : String(err) });
    }
  }
}

async function handleResult(batchId: string, line: AnthropicSdk.Messages.MessageBatchIndividualResponse): Promise<"done" | "failed" | "requeued" | "skipped"> {
  // Claim it: only one sweep charges and continues an answer.
  const claimed = await prisma.aiBatchRequest.updateMany({ where: { id: line.custom_id, batchId, status: "SUBMITTED" }, data: { status: "HANDLING", resultType: line.result.type } });
  if (claimed.count === 0) return "skipped";
  const row = await prisma.aiBatchRequest.findUniqueOrThrow({ where: { id: line.custom_id } });
  const target = { task: row.task as AiTaskKey, initiator: row.initiator, jobId: row.jobId ?? undefined, projectId: row.projectId, userId: row.userId };

  if (line.result.type !== "succeeded") {
    const error = line.result.type === "errored" ? JSON.stringify(line.result.error).slice(0, 500) : line.result.type;
    void recordAiCall(target, { outcome: "FAILED", model: (row.params as { model?: string }).model ?? null, viaBatch: true });
    const status = nextStatusAfterResult(line.result.type, row.attempts);
    await prisma.aiBatchRequest.update({
      where: { id: row.id },
      data: status === "QUEUED" ? { status, batchId: null, lastError: error } : { status, lastError: error, finishedAt: new Date() },
    });
    return status === "QUEUED" ? "requeued" : "failed";
  }

  const message = line.result.message;
  const aiCallId = await chargeAiBatchResult({ ...target, chargeTarget: row.chargeTarget as AiCreditTarget | null }, message.model, message.usage);
  return continueWith(row, message, aiCallId);
}

async function continueWith(row: AiBatchRequest, message: AnthropicSdk.Message, aiCallId: string | null): Promise<"done" | "failed"> {
  const handler = AI_BATCH_HANDLERS[row.handler as keyof typeof AI_BATCH_HANDLERS];
  try {
    if (!handler) throw new Error(`no batch handler "${row.handler}"`);
    const made = await handler(message, row.payload as never);
    await prisma.aiBatchRequest.update({ where: { id: row.id }, data: { status: "DONE", aiCallId, finishedAt: new Date() } });
    logger.info("ai batch: handled", { id: row.id, handler: row.handler, made });
    return "done";
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error("ai batch: handler failed", { id: row.id, handler: row.handler, error });
    await prisma.aiBatchRequest.update({ where: { id: row.id }, data: { status: "FAILED", aiCallId, lastError: error, finishedAt: new Date() } });
    return "failed";
  }
}

async function recover(now: Date) {
  const before = new Date(now.getTime() - STALE_MS);
  // A send that died before the batch id was saved: send again. If the batch
  // was in fact created, the continuations don't save the same thing twice
  // (they check for an open suggestion first).
  await prisma.aiBatchRequest.updateMany({ where: { status: "SUBMITTED", batchId: { startsWith: PENDING_PREFIX }, submittedAt: { lt: before } }, data: { status: "QUEUED", batchId: null } });
  // A continuation that never finished: it may have saved something, so it
  // isn't run again.
  await prisma.aiBatchRequest.updateMany({ where: { status: "HANDLING", updatedAt: { lt: before } }, data: { status: "FAILED", lastError: "stopped while handling the answer", finishedAt: now } });
}

// With the flag off (or no batch API) whatever is queued is made as ordinary
// calls, one by one, at the ordinary price.
async function runDirectly(out: AiBatchSweepResult) {
  const client = await getAiBatchClient();
  const rows = await prisma.aiBatchRequest.findMany({ where: { status: "QUEUED" }, orderBy: { createdAt: "asc" }, take: 20 });
  for (const row of rows) {
    const claimed = await prisma.aiBatchRequest.updateMany({ where: { id: row.id, status: "QUEUED" }, data: { status: "HANDLING", attempts: { increment: 1 }, submittedAt: new Date() } });
    if (claimed.count === 0) continue;
    if (!client) {
      await prisma.aiBatchRequest.update({ where: { id: row.id }, data: { status: "FAILED", lastError: "no AI provider for queued requests", finishedAt: new Date() } });
      out.failed++;
      continue;
    }
    const target = { task: row.task as AiTaskKey, initiator: row.initiator, jobId: row.jobId ?? undefined, projectId: row.projectId, userId: row.userId };
    let message: AnthropicSdk.Message;
    try {
      message = await client.messages.create(row.params as unknown as AnthropicSdk.MessageCreateParamsNonStreaming, { timeout: 120_000, maxRetries: 1 });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      void recordAiCall(target, { outcome: "FAILED", model: (row.params as { model?: string }).model ?? null });
      await prisma.aiBatchRequest.update({ where: { id: row.id }, data: { status: "FAILED", lastError: error, finishedAt: new Date() } });
      out.failed++;
      continue;
    }
    const aiCallId = await chargeAiBatchResult({ ...target, chargeTarget: row.chargeTarget as AiCreditTarget | null }, message.model, message.usage, { batch: false });
    if ((await continueWith(row, message, aiCallId)) === "done") out.direct++;
    else out.failed++;
  }
}
