import type AnthropicSdk from "@anthropic-ai/sdk";
import { adaptParams, rejectsForcedToolChoice, responseText, thinksByDefault, withModelCompat } from "../lib/aiModels";

// #372: call sites written for forced tool use keep working on the new models.

const base = { max_tokens: 1000, messages: [{ role: "user" as const, content: "hej" }], tools: [{ name: "fill", input_schema: { type: "object" as const } }] };

describe("which models need what", () => {
  it("knows the new generation", () => {
    expect(rejectsForcedToolChoice("claude-sonnet-5-5")).toBe(true);
    expect(rejectsForcedToolChoice("claude-haiku-5-5")).toBe(false);
    expect(rejectsForcedToolChoice("claude-sonnet-4-6")).toBe(false);
    expect(thinksByDefault("claude-haiku-5-5")).toBe(true);
    expect(thinksByDefault("claude-sonnet-4-6")).toBe(false);
  });
});

describe("adaptParams", () => {
  it("leaves older models alone", () => {
    const p = { ...base, model: "claude-sonnet-4-6", tool_choice: { type: "tool" as const, name: "fill" } };
    expect(adaptParams(p)).toEqual({ params: p, required: undefined });
  });

  it("turns forced tool use into auto with an instruction on Sonnet 5.5", () => {
    const { params, required } = adaptParams({ ...base, model: "claude-sonnet-5-5", system: "Du är X.", tool_choice: { type: "tool", name: "fill" } });
    expect(params.tool_choice).toEqual({ type: "auto" });
    expect(params.system).toMatch(/Du är X\.[\s\S]*anropa verktyget fill/);
    expect(required).toBe("fill");
    expect(params.output_config?.effort).toBe("medium");
    expect(params.max_tokens).toBeGreaterThan(1000);
  });

  it("keeps forced tool use on Haiku 5.5, with low effort", () => {
    const { params, required } = adaptParams({ ...base, model: "claude-haiku-5-5", tool_choice: { type: "tool", name: "fill" } });
    expect(params.tool_choice).toEqual({ type: "tool", name: "fill" });
    expect(required).toBeUndefined();
    expect(params.output_config?.effort).toBe("low");
  });

  it("keeps an effort the caller chose", () => {
    const { params } = adaptParams({ ...base, model: "claude-sonnet-5-5", output_config: { effort: "high" } });
    expect(params.output_config?.effort).toBe("high");
  });
});

describe("withModelCompat", () => {
  const msg = (content: unknown[], stop = "end_turn") => ({ content, stop_reason: stop }) as unknown as AnthropicSdk.Message;
  const client = (responses: AnthropicSdk.Message[]) => {
    const create = jest.fn(async () => responses.shift());
    return { create, client: withModelCompat({ messages: { create } } as unknown as AnthropicSdk) };
  };
  const forced = { ...base, model: "claude-sonnet-5-5", tool_choice: { type: "tool" as const, name: "fill" } };

  it("asks once more when the model answers in text", async () => {
    const { create, client: c } = client([msg([{ type: "text", text: "Här är svaret" }]), msg([{ type: "tool_use", name: "fill", id: "t", input: {} }])]);
    const res = await c.messages.create(forced);
    expect(create).toHaveBeenCalledTimes(2);
    expect(res.content[0]).toMatchObject({ type: "tool_use", name: "fill" });
    const retry = (create.mock.calls[1] as unknown[])[0] as { messages: { content: { text: string }[] }[] };
    expect(JSON.stringify(retry.messages.at(-1))).toMatch(/anropa verktyget fill/);
  });

  it("doesn't retry when the tool was called, or the turn was paused", async () => {
    const ok = client([msg([{ type: "thinking", thinking: "" }, { type: "tool_use", name: "fill", id: "t", input: {} }])]);
    await ok.client.messages.create(forced);
    expect(ok.create).toHaveBeenCalledTimes(1);
    const paused = client([msg([{ type: "server_tool_use", name: "web_search", id: "s", input: {} }], "pause_turn")]);
    await paused.client.messages.create(forced);
    expect(paused.create).toHaveBeenCalledTimes(1);
  });
});

it("responseText skips thinking blocks", () => {
  expect(responseText({ content: [{ type: "thinking", thinking: "", signature: "" }, { type: "text", text: " Svar " }] as AnthropicSdk.ContentBlock[] })).toBe("Svar");
});
