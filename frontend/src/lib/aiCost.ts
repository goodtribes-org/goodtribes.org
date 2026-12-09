import type AnthropicSdk from "@anthropic-ai/sdk";
import { modelPrice } from "@/lib/aiModels";

// What one messages.create call cost, from the response's usage block —
// what the project AI budget is charged (see recordAiProjectSpend in
// lib/anthropic.ts). Prices are Anthropic's first-party list prices; Vertex
// bills Claude separately, so on Vertex these are relative weights (Haiku
// cheap, Opus expensive, web search extra), not the exact invoice. That's
// all the budget needs: a cheap iteration must cost a fraction of a full
// phase fill.
//
// $X per million tokens = X micro-dollars per token, so the table is in
// $/MTok and costs come out in whole micro-dollars.

// Prices live in the model registry (lib/aiModels.ts, steg 10).
export { modelPrice };

// Cache writes (5-minute TTL, the only one used here — see
// cachedSystemBlock) cost 1.25x input, cache reads 0.1x.
const CACHE_WRITE_FACTOR = 1.25;
const CACHE_READ_FACTOR = 0.1;
// Web search is billed per search: $10 per 1 000.
const WEB_SEARCH_MICRO_USD = 10_000;

// The Message Batches API (#585) costs half, tokens and cache alike; web
// searches cost the same.
export const BATCH_FACTOR = 0.5;

export function costMicroUsd(model: string, usage: AnthropicSdk.Usage, opts: { batch?: boolean } = {}): number {
  const p = modelPrice(model);
  const tokens =
    (usage.input_tokens ?? 0) * p.input +
    (usage.output_tokens ?? 0) * p.output +
    (usage.cache_creation_input_tokens ?? 0) * p.input * CACHE_WRITE_FACTOR +
    (p.cacheRead !== undefined ? (usage.cache_read_input_tokens ?? 0) * p.cacheRead : (usage.cache_read_input_tokens ?? 0) * p.input * CACHE_READ_FACTOR);
  const searches = (usage.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_MICRO_USD;
  return Math.ceil(tokens * (opts.batch ? BATCH_FACTOR : 1) + searches);
}
