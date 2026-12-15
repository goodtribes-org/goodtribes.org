import type AnthropicSdk from "@anthropic-ai/sdk";

import { logger } from "@/lib/logger";
import { azurePrice } from "@/lib/aiAzureRules";

// ─── The model tiers (AI-motorns plan steg 10, #520) ────────────────────────
// The task registry (lib/aiTasks.ts) gives every task a tier; the gate
// (getAiClientFor) wraps the client so each call goes to that tier's model.
// Call sites never name a model: they pass TASK_MODEL ("the task's tier"),
// or a cheaper tier for a small part of a bigger task — never a dearer one.
//
//   fast      Haiku 5.5   short, structured tasks: suggestions, estimates,
//                         Drömguiden's follow-up question, mind maps
//   standard  Sonnet 5.5  judgment: the fills, Kritikern, the gates, the
//                         coach, Drömsamtalet
//   advanced  Opus 5.5    switched off (AI_ADVANCED_ENABLED) until steg 11 has
//                         tested it, and only for tasks in ADVANCED_TASKS
//
// The emergency switches stay: AI_MODEL_FAST / AI_MODEL_SMART /
// AI_MODEL_ADVANCED in the environment override a tier's model with no
// deploy (e.g. back to an older model if a new one misbehaves).
export type AiModelTier = "fast" | "standard" | "advanced";
const TIER_ORDER: readonly AiModelTier[] = ["fast", "standard", "advanced"];

export const AI_MODEL_TIERS: Record<AiModelTier, { model: string; env: string }> = {
  fast: { model: "claude-haiku-5-5", env: "AI_MODEL_FAST" },
  standard: { model: "claude-sonnet-5-5", env: "AI_MODEL_SMART" },
  advanced: { model: "claude-opus-5-5", env: "AI_MODEL_ADVANCED" },
};

/** "The task's own tier": what a call site passes as `model`. */
export const TASK_MODEL = "task";
export type AiModelRequest = typeof TASK_MODEL | AiModelTier;

export const isAdvancedEnabled = () => process.env.AI_ADVANCED_ENABLED === "1";

/** A tier's model ID. Advanced falls back to standard while it's switched off. */
export function modelForTier(tier: AiModelTier): string {
  const t = tier === "advanced" && !isAdvancedEnabled() ? "standard" : tier;
  const { model, env } = AI_MODEL_TIERS[t];
  return process.env[env] || model;
}

/** The tier a call gets: what it asked for, but never above its task's tier. */
export function resolveTier(requested: unknown, taskTier: AiModelTier): AiModelTier {
  if (requested === TASK_MODEL) return taskTier;
  if (typeof requested === "string" && (TIER_ORDER as readonly string[]).includes(requested)) {
    const r = requested as AiModelTier;
    return TIER_ORDER.indexOf(r) <= TIER_ORDER.indexOf(taskTier) ? r : taskTier;
  }
  // A model ID or anything else: the registry decides, not the call site.
  logger.warn("ai model: call site named a model, using the task's tier", { requested: String(requested), taskTier });
  return taskTier;
}

// Wraps a client so every messages.create goes to the tier's model. Applied
// outermost by the gate, so the spend metering and withModelCompat further
// in see the real model ID.
export function withTierModel(client: AnthropicSdk, taskTier: AiModelTier): AnthropicSdk {
  const create = client.messages.create.bind(client.messages) as (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) => unknown;
  const messages = Object.create(client.messages, {
    create: {
      value: (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) =>
        create({ ...params, model: modelForTier(resolveTier(params.model, taskTier)) }, options),
    },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}

// ─── Prices ─────────────────────────────────────────────────────────────────
// Anthropic's first-party list prices, $ per million tokens (= micro-dollars
// per token), as of PRICES_AS_OF. On Vertex they're relative weights, not the
// invoice. Model families rather than the three tiers' IDs, because old log
// rows and a model set with an emergency switch need a price too.
// cacheRead: where the model's cache-read price isn't 0.1x input.
export const PRICES_AS_OF = "2026-12-01";
export type ModelPrice = { input: number; output: number; cacheRead?: number };

// First match wins — more specific IDs before their family. Unknown models
// fall back to Opus pricing: overcharging the budget is safer than letting
// a new expensive model through as if it were free.
const PRICES: [RegExp, ModelPrice][] = [
  [/^claude-(fable|mythos)/, { input: 10, output: 50 }],
  [/^claude-opus-5-5/, { input: 4, output: 20 }],
  [/^claude-opus/, { input: 5, output: 25 }],
  [/^claude-sonnet-5-5/, { input: 2, output: 10, cacheRead: 0.1 }],
  [/^claude-sonnet-5/, { input: 2, output: 10 }],
  [/^claude-sonnet/, { input: 3, output: 15 }],
  // Haiku 5.5 costs $0.50 / $2.50 above 100K prompt tokens; nothing here
  // sends prompts that long, so the lower tier is used.
  [/^claude-haiku-5-5/, { input: 0.1, output: 0.5 }],
  [/^claude-haiku/, { input: 1, output: 5 }],
];
const FALLBACK_PRICE: ModelPrice = { input: 5, output: 25 };

export function modelPrice(model: string): ModelPrice {
  // Azure's models (#732) are logged as "azure:<deployment>", priced from the
  // environment; without a price they get the fallback, never a free ride.
  if (model.startsWith("azure:")) return azurePrice(process.env) ?? FALLBACK_PRICE;
  for (const [re, price] of PRICES) if (re.test(model)) return price;
  return FALLBACK_PRICE;
}

// The current model generation thinks by default and takes an effort level.
const THINKING_BY_DEFAULT = /^claude-(sonnet-5|haiku-5|opus-5|fable|mythos)/;
// …and some of it rejects forced tool use (tool_choice "tool"/"any") with a 400.
const REJECTS_FORCED_TOOL = /^claude-(sonnet-5-5|opus-5-5|fable-5-[1-9]|mythos-5-[1-9])/;
// Thinking counts toward max_tokens; call sites were sized for answers only.
const THINKING_HEADROOM = 4000;

export function thinksByDefault(model: string): boolean {
  return THINKING_BY_DEFAULT.test(model);
}
export function rejectsForcedToolChoice(model: string): boolean {
  return REJECTS_FORCED_TOOL.test(model);
}

type Params = AnthropicSdk.MessageCreateParamsNonStreaming & { output_config?: { effort?: string } & Record<string, unknown> };

const toolInstruction = (name: string | null) =>
  name ? `Svara genom att anropa verktyget ${name}. Skriv inget svar utanför verktyget.` : "Svara genom att anropa ett av verktygen.";

function appendSystem(system: Params["system"], text: string): Params["system"] {
  if (!system) return text;
  if (typeof system === "string") return `${system}\n\n${text}`;
  return [...system, { type: "text", text }];
}

// The request as the model it goes to wants it. Returns which tool the caller
// required (null = any tool, undefined = none), so the response can be checked.
export function adaptParams(params: Params): { params: Params; required: string | null | undefined } {
  let out: Params = { ...params };
  let required: string | null | undefined;
  if (thinksByDefault(out.model)) {
    // Explicit effort on every call: low for the fast model, medium otherwise.
    if (!out.output_config?.effort) out = { ...out, output_config: { ...out.output_config, effort: /haiku/.test(out.model) ? "low" : "medium" } };
    out.max_tokens = out.max_tokens + THINKING_HEADROOM;
  }
  const choice = out.tool_choice;
  if (rejectsForcedToolChoice(out.model) && choice && (choice.type === "tool" || choice.type === "any")) {
    required = choice.type === "tool" ? choice.name : null;
    out = { ...out, tool_choice: { type: "auto" }, system: appendSystem(out.system, toolInstruction(required)) };
  }
  return { params: out, required };
}

export function calledRequiredTool(message: AnthropicSdk.Message, required: string | null): boolean {
  return message.content.some((b) => b.type === "tool_use" && (required === null || b.name === required));
}

// One more nudge at the end of the conversation, for the retry.
function nudged(params: Params, required: string | null): Params {
  const messages = [...params.messages];
  const last = messages[messages.length - 1];
  const note = { type: "text" as const, text: `(${toolInstruction(required)})` };
  if (last?.role === "user") {
    const content = typeof last.content === "string" ? [{ type: "text" as const, text: last.content }, note] : [...last.content, note];
    messages[messages.length - 1] = { ...last, content };
  } else {
    messages.push({ role: "user", content: [note] });
  }
  return { ...params, messages };
}

// Wraps a client so call sites written for forced tool use keep working on
// models that reject it: the call goes out as tool_choice "auto" with an
// instruction, and if the model answers in text instead, it's asked once more.
// A second text answer comes back as it is — callers already treat a missing
// tool_use as a failed call.
export function withModelCompat(client: AnthropicSdk): AnthropicSdk {
  const create = client.messages.create.bind(client.messages) as (params: Params, options?: AnthropicSdk.RequestOptions) => Promise<unknown>;
  const messages = Object.create(client.messages, {
    create: {
      value: async (params: Params, options?: AnthropicSdk.RequestOptions) => {
        if ((params as { stream?: boolean }).stream) return create(params, options);
        const { params: adapted, required } = adaptParams(params);
        const first = (await create(adapted, options)) as AnthropicSdk.Message;
        // Only a finished text answer is retried — pause_turn (a server tool
        // like web search is mid-way; the caller continues it), max_tokens and
        // refusal come back as they are.
        if (required === undefined || calledRequiredTool(first, required) || first.stop_reason !== "end_turn") return first;
        return create(nudged(adapted, required), options);
      },
    },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}

// The answer's text. With thinking on, the first block can be a thinking
// block, so never read content[0] directly.
export function responseText(message: { content: AnthropicSdk.ContentBlock[] }): string {
  return message.content
    .filter((b): b is AnthropicSdk.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}
