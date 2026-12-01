import type AnthropicSdk from "@anthropic-ai/sdk";

// AI-modellerna (#372). Every call site names one of these two instead of a
// model ID of its own, so the next switch is one line here — or no deploy at
// all: AI_MODEL_SMART / AI_MODEL_FAST in the environment override them (e.g.
// back to claude-sonnet-4-6 if the new model misbehaves in production).
//
// SMART: judgment — idea and phase fills, Kritikern, the gates, the coach,
// Drömsamtalet. FAST: short, structured tasks — suggestions, estimates, the
// guide's follow-up question, mind maps.
export const AI_MODEL_SMART = process.env.AI_MODEL_SMART || "claude-sonnet-5-5";
export const AI_MODEL_FAST = process.env.AI_MODEL_FAST || "claude-haiku-5-5";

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
