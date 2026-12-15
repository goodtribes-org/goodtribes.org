import { AzureUnsupported, fromChatResponse, toChatRequest } from "../lib/aiAzureFormat";
import {
  AZURE_DEFAULTS,
  azureBlockReason,
  maxSafeTpm,
  parseAzureConfig,
  worstCaseMonthlyMicroUsd,
  type AzureConfig,
} from "../lib/aiAzureRules";
import { modelPrice } from "../lib/aiModels";
import { AI_TASKS } from "../lib/aiTasks";

const TASKS = Object.keys(AI_TASKS);

const ENV = {
  AZURE_AI_ENDPOINT: "https://goodtribes.openai.azure.com/openai/v1/",
  AZURE_AI_API_KEY: "test-key",
  AZURE_AI_DEPLOYMENT: "small-model",
  AZURE_AI_PRICE_INPUT_USD: "0.4",
  AZURE_AI_PRICE_OUTPUT_USD: "1.6",
  AZURE_AI_TPM: "2000",
  AZURE_AI_TASKS: "idea.critique, kanban.task-estimate",
};

function config(over: Record<string, string> = {}): AzureConfig {
  const r = parseAzureConfig({ ...ENV, ...over }, TASKS);
  if (!r.ok) throw new Error(r.reason);
  return r.config;
}

describe("Azure settings (#732)", () => {
  it("reads a full configuration with the credit's defaults", () => {
    const c = config();
    expect(c.endpoint).toBe("https://goodtribes.openai.azure.com/openai/v1");
    expect([...c.tasks]).toEqual(["idea.critique", "kanban.task-estimate"]);
    expect(c.monthlyCapMicroUsd).toBe(AZURE_DEFAULTS.monthlyBudgetUsd * 1_000_000);
    expect(c.creditStarts.toISOString().slice(0, 10)).toBe("2026-12-15");
    expect(c.creditEnds.toISOString().slice(0, 10)).toBe("2027-12-15");
  });

  it("is off without tasks, prices, TPM or an https endpoint", () => {
    expect(parseAzureConfig({ ...ENV, AZURE_AI_TASKS: "" }, TASKS).ok).toBe(false);
    expect(parseAzureConfig({ ...ENV, AZURE_AI_PRICE_OUTPUT_USD: undefined }, TASKS).ok).toBe(false);
    expect(parseAzureConfig({ ...ENV, AZURE_AI_TPM: "0" }, TASKS).ok).toBe(false);
    expect(parseAzureConfig({ ...ENV, AZURE_AI_ENDPOINT: "http://x" }, TASKS).ok).toBe(false);
    expect(parseAzureConfig({ ...ENV, AZURE_AI_API_KEY: "" }, TASKS).ok).toBe(false);
  });

  it("refuses unknown task names instead of ignoring them", () => {
    const r = parseAzureConfig({ ...ENV, AZURE_AI_TASKS: "idea.critique,no.such-task" }, TASKS);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining("no.such-task") });
  });
});

describe("The three layers' rules (#732)", () => {
  const inCredit = new Date("2027-03-10T12:00:00Z");

  it("allows a call inside the credit period, under both caps, with a safe TPM", () => {
    expect(azureBlockReason({ config: config(), now: inCredit, monthSpendMicroUsd: 0, periodSpendMicroUsd: 0 })).toBeNull();
  });

  it("never uses Azure before or after the credit", () => {
    const c = config();
    expect(azureBlockReason({ config: c, now: new Date("2026-12-14T23:00:00Z"), monthSpendMicroUsd: 0, periodSpendMicroUsd: 0 })).toBe("credit_not_started");
    expect(azureBlockReason({ config: c, now: new Date("2027-12-15T00:00:00Z"), monthSpendMicroUsd: 0, periodSpendMicroUsd: 0 })).toBe("credit_ended");
  });

  it("refuses a TPM quota whose full use for a month would pass the monthly cap", () => {
    const price = { input: 0.4, output: 1.6 };
    const safe = maxSafeTpm(150_000_000, price);
    expect(worstCaseMonthlyMicroUsd(safe, price)).toBeLessThanOrEqual(150_000_000);
    expect(worstCaseMonthlyMicroUsd(safe + 1, price)).toBeGreaterThan(150_000_000);
    const tooHigh = config({ AZURE_AI_TPM: String(safe + 1) });
    expect(azureBlockReason({ config: tooHigh, now: inCredit, monthSpendMicroUsd: 0, periodSpendMicroUsd: 0 })).toBe("tpm_too_high");
  });

  it("stops at 95 % of the month and 90 % of the credit", () => {
    const c = config();
    expect(azureBlockReason({ config: c, now: inCredit, monthSpendMicroUsd: 0.95 * c.monthlyCapMicroUsd, periodSpendMicroUsd: 0 })).toBe("month_cap");
    expect(azureBlockReason({ config: c, now: inCredit, monthSpendMicroUsd: 0, periodSpendMicroUsd: 0.9 * c.creditMicroUsd })).toBe("credit_cap");
  });

  it("prices an Azure answer from the environment, and dearly without a price", () => {
    const before = { ...process.env };
    process.env.AZURE_AI_PRICE_INPUT_USD = "0.4";
    process.env.AZURE_AI_PRICE_OUTPUT_USD = "1.6";
    expect(modelPrice("azure:small-model")).toEqual({ input: 0.4, output: 1.6 });
    delete process.env.AZURE_AI_PRICE_OUTPUT_USD;
    expect(modelPrice("azure:small-model").output).toBeGreaterThanOrEqual(25);
    process.env = before;
  });
});

describe("Translating a Claude call for Azure (#732)", () => {
  it("translates system, turns, tools, a tool result and a forced tool", () => {
    const req = toChatRequest(
      {
        model: "claude-haiku-5-5",
        max_tokens: 500,
        system: [{ type: "text", text: "Du är kritikern." }],
        tools: [{ name: "critique", description: "Ge kritik", input_schema: { type: "object", properties: { points: { type: "array" } } } }],
        tool_choice: { type: "tool", name: "critique" },
        messages: [
          { role: "user", content: "Granska idén." },
          { role: "assistant", content: [{ type: "text", text: "Jag tittar." }, { type: "tool_use", id: "t1", name: "critique", input: { points: [] } }] },
          { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }, { type: "text", text: "Fortsätt." }] },
        ],
      },
      "small-model",
    );
    expect(req.model).toBe("small-model");
    expect(req.max_completion_tokens).toBe(500);
    expect(req.messages).toEqual([
      { role: "system", content: "Du är kritikern." },
      { role: "user", content: "Granska idén." },
      { role: "assistant", content: "Jag tittar.", tool_calls: [{ id: "t1", type: "function", function: { name: "critique", arguments: '{"points":[]}' } }] },
      { role: "tool", tool_call_id: "t1", content: "ok" },
      { role: "user", content: "Fortsätt." },
    ]);
    expect(req.tools?.[0]).toEqual({ type: "function", function: { name: "critique", description: "Ge kritik", parameters: { type: "object", properties: { points: { type: "array" } } } } });
    expect(req.tool_choice).toEqual({ type: "function", function: { name: "critique" } });
  });

  it("leaves web search, images and streaming to Claude", () => {
    const base = { model: "m", max_tokens: 10, messages: [{ role: "user" as const, content: "hej" }] };
    expect(() => toChatRequest({ ...base, tools: [{ type: "web_search_20250305", name: "web_search" }] } as never, "d")).toThrow(AzureUnsupported);
    expect(() =>
      toChatRequest({ ...base, messages: [{ role: "user", content: [{ type: "image", source: { type: "url", url: "https://x/y.png" } }] }] } as never, "d"),
    ).toThrow(AzureUnsupported);
    expect(() => toChatRequest({ ...base, stream: true } as never, "d")).toThrow(AzureUnsupported);
  });

  it("turns the answer back into a Claude message, tool call and usage included", () => {
    const msg = fromChatResponse(
      {
        id: "c1",
        choices: [{ finish_reason: "tool_calls", message: { content: null, tool_calls: [{ id: "t9", type: "function", function: { name: "critique", arguments: '{"points":["a"]}' } }] } }],
        usage: { prompt_tokens: 120, completion_tokens: 30 },
      },
      "small-model",
    );
    expect(msg.model).toBe("azure:small-model");
    expect(msg.stop_reason).toBe("tool_use");
    expect(msg.content).toEqual([{ type: "tool_use", id: "t9", name: "critique", input: { points: ["a"] } }]);
    expect(msg.usage.input_tokens).toBe(120);
    expect(msg.usage.output_tokens).toBe(30);
  });

  it("maps a plain answer and a cut-off answer", () => {
    const text = fromChatResponse({ choices: [{ finish_reason: "stop", message: { content: "Hej" } }] }, "d");
    expect(text.content).toEqual([expect.objectContaining({ type: "text", text: "Hej" })]);
    expect(text.stop_reason).toBe("end_turn");
    expect(fromChatResponse({ choices: [{ finish_reason: "length", message: { content: "Hej" } }] }, "d").stop_reason).toBe("max_tokens");
  });

  it("throws on tool arguments that are not JSON, so the call goes to Claude", () => {
    expect(() =>
      fromChatResponse({ choices: [{ finish_reason: "tool_calls", message: { tool_calls: [{ id: "x", type: "function", function: { name: "t", arguments: "{oops" } }] } }] }, "d"),
    ).toThrow();
  });
});
