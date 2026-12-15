import type AnthropicSdk from "@anthropic-ai/sdk";

// Translates a Claude messages.create request into an OpenAI-style chat
// completions request (what Azure's Microsoft-billed models speak: GPT,
// Mistral, Llama …) and the answer back, so every call site keeps writing
// Claude requests and reading Claude responses (#732). Pure: no I/O.
//
// Only what a text-and-tools call needs is translated. Anything else (images,
// documents, server tools such as web search, thinking blocks in the history,
// streaming) throws AzureUnsupported, and lib/aiAzure.ts then sends the call
// to Claude instead — a call is never sent half-translated.

export class AzureUnsupported extends Error {
  constructor(what: string) {
    super(`Azure cannot take this call: ${what}`);
    this.name = "AzureUnsupported";
  }
}

type ChatTool = { type: "function"; function: { name: string; description?: string; parameters: unknown } };
type ChatToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ChatRequest = {
  model: string;
  messages: ChatMessage[];
  max_completion_tokens: number;
  tools?: ChatTool[];
  tool_choice?: "auto" | "none" | "required" | { type: "function"; function: { name: string } };
  stop?: string[];
};

export type ChatResponse = {
  id?: string;
  choices?: {
    finish_reason?: string | null;
    message?: { content?: string | null; tool_calls?: ChatToolCall[] | null; refusal?: string | null };
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

function systemText(system: AnthropicSdk.MessageCreateParams["system"]): string | null {
  if (!system) return null;
  if (typeof system === "string") return system;
  return system.map((b) => b.text).join("\n\n");
}

function toolResultText(content: AnthropicSdk.ToolResultBlockParam["content"]): string {
  if (content === undefined) return "";
  if (typeof content === "string") return content;
  return content
    .map((b) => {
      if (b.type !== "text") throw new AzureUnsupported(`a ${b.type} block in a tool result`);
      return b.text;
    })
    .join("\n");
}

function convertMessage(m: AnthropicSdk.MessageParam): ChatMessage[] {
  if (typeof m.content === "string") return [{ role: m.role, content: m.content }];
  if (m.role === "assistant") {
    const text: string[] = [];
    const calls: ChatToolCall[] = [];
    for (const b of m.content) {
      if (b.type === "text") text.push(b.text);
      else if (b.type === "tool_use") calls.push({ id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } });
      else throw new AzureUnsupported(`a ${b.type} block from the assistant`);
    }
    return [{ role: "assistant", content: text.length ? text.join("") : null, ...(calls.length ? { tool_calls: calls } : {}) }];
  }
  // A user turn: tool results become their own "tool" messages, before the text.
  const out: ChatMessage[] = [];
  const text: string[] = [];
  for (const b of m.content) {
    if (b.type === "text") text.push(b.text);
    else if (b.type === "tool_result") out.push({ role: "tool", tool_call_id: b.tool_use_id, content: toolResultText(b.content) });
    else throw new AzureUnsupported(`a ${b.type} block from the user`);
  }
  if (text.length) out.push({ role: "user", content: text.join("\n") });
  return out;
}

function convertTools(tools: AnthropicSdk.MessageCreateParams["tools"]): ChatTool[] | undefined {
  if (!tools?.length) return undefined;
  return tools.map((t) => {
    // Server tools (web search …) have a type and no input_schema.
    if (!("input_schema" in t) || ("type" in t && t.type && t.type !== "custom")) throw new AzureUnsupported(`the server tool ${"name" in t ? t.name : "?"}`);
    return { type: "function", function: { name: t.name, ...(t.description ? { description: t.description } : {}), parameters: t.input_schema } };
  });
}

function convertToolChoice(choice: AnthropicSdk.MessageCreateParams["tool_choice"]): ChatRequest["tool_choice"] {
  if (!choice) return undefined;
  if (choice.type === "auto") return "auto";
  if (choice.type === "none") return "none";
  if (choice.type === "any") return "required";
  return { type: "function", function: { name: choice.name } };
}

/** The Claude request as a chat completions request for the given deployment. */
export function toChatRequest(params: AnthropicSdk.MessageCreateParams, deployment: string): ChatRequest {
  if ((params as { stream?: boolean }).stream) throw new AzureUnsupported("streaming");
  const messages: ChatMessage[] = [];
  const system = systemText(params.system);
  if (system) messages.push({ role: "system", content: system });
  for (const m of params.messages) messages.push(...convertMessage(m));
  const tools = convertTools(params.tools);
  const toolChoice = tools ? convertToolChoice(params.tool_choice) : undefined;
  return {
    model: deployment,
    messages,
    max_completion_tokens: params.max_tokens,
    ...(tools ? { tools } : {}),
    ...(toolChoice ? { tool_choice: toolChoice } : {}),
    ...(params.stop_sequences?.length ? { stop: params.stop_sequences } : {}),
  };
}

const STOP_REASONS: Record<string, AnthropicSdk.StopReason> = {
  stop: "end_turn",
  length: "max_tokens",
  tool_calls: "tool_use",
  function_call: "tool_use",
  content_filter: "refusal",
};

/** The model name an Azure answer is logged and priced under. */
export const azureModelName = (deployment: string) => `azure:${deployment}`;

/**
 * The chat completions answer as a Claude Message. Cached prompt tokens are
 * counted as ordinary input: Azure charges them less, so the cost is never
 * underestimated.
 */
export function fromChatResponse(res: ChatResponse, deployment: string): AnthropicSdk.Message {
  const choice = res.choices?.[0];
  if (!choice?.message) throw new Error("Azure answered without a message");
  const content: AnthropicSdk.ContentBlock[] = [];
  const text = choice.message.content ?? choice.message.refusal ?? "";
  if (text) content.push({ type: "text", text, citations: null } as AnthropicSdk.TextBlock);
  for (const call of choice.message.tool_calls ?? []) {
    let input: unknown;
    try {
      input = call.function.arguments ? JSON.parse(call.function.arguments) : {};
    } catch {
      throw new Error(`Azure answered with tool arguments that are not JSON (${call.function.name})`);
    }
    content.push({ type: "tool_use", id: call.id, name: call.function.name, input } as AnthropicSdk.ToolUseBlock);
  }
  const stop = STOP_REASONS[choice.finish_reason ?? ""] ?? (content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn");
  return {
    id: res.id ?? "azure",
    type: "message",
    role: "assistant",
    model: azureModelName(deployment),
    content,
    stop_reason: stop,
    stop_sequence: null,
    usage: {
      input_tokens: res.usage?.prompt_tokens ?? 0,
      output_tokens: res.usage?.completion_tokens ?? 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
  } as AnthropicSdk.Message;
}
