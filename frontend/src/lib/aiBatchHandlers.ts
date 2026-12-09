import type AnthropicSdk from "@anthropic-ai/sdk";
import type { AiBatchHandlerName } from "@/lib/aiBatch";
import { handleNextCardsAnswer, handleSummaryAnswer } from "@/lib/projectAgents";

// Every continuation a queued AI request can run when its answer comes back
// (#585). The sweep (lib/aiBatchSweep.ts) looks the request's handler up
// here; a call made at once runs the same function directly (runOrQueue).
// A new batchable task needs its continuation here.
export const AI_BATCH_HANDLERS: Record<AiBatchHandlerName, (message: AnthropicSdk.Message, payload: never) => Promise<number>> = {
  "agent.summary": handleSummaryAnswer,
  "agent.next-cards": handleNextCardsAnswer,
};
