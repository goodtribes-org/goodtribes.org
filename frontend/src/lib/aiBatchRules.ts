// Pure rules for the batch queue (#585, lib/aiBatchSweep.ts).

/** Times a request is sent before an errored or expired one is given up. */
export const AI_BATCH_MAX_ATTEMPTS = 3;
/** Requests per batch (the API takes up to 100 000; ours stay far below). */
export const AI_BATCH_MAX_REQUESTS = 1000;

export type AiBatchResultType = "succeeded" | "errored" | "canceled" | "expired";

/**
 * Where a request goes after a result that isn't an answer: back in the queue
 * while it has sends left, otherwise failed. Errored, cancelled and expired
 * alike: each send counts, so nothing is sent forever.
 */
export function nextStatusAfterResult(_type: Exclude<AiBatchResultType, "succeeded">, attempts: number): "QUEUED" | "FAILED" {
  return attempts < AI_BATCH_MAX_ATTEMPTS ? "QUEUED" : "FAILED";
}
