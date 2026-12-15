jest.mock("../lib/redis", () => ({ redisPub: { exists: jest.fn().mockResolvedValue(0), set: jest.fn().mockResolvedValue("OK"), get: jest.fn().mockResolvedValue(null) } }));
jest.mock("../lib/prisma", () => ({ prisma: { aiCall: { aggregate: jest.fn().mockResolvedValue({ _sum: { costMicroUsd: 0 } }) } } }));

import type AnthropicSdk from "@anthropic-ai/sdk";
import { withAzureFallback } from "../lib/aiAzure";
import { parseAzureConfig } from "../lib/aiAzureRules";
import { AI_TASKS } from "../lib/aiTasks";
import { redisPub } from "../lib/redis";

const parsed = parseAzureConfig(
  {
    AZURE_AI_ENDPOINT: "https://x.openai.azure.com/openai/v1",
    AZURE_AI_API_KEY: "k",
    AZURE_AI_DEPLOYMENT: "small",
    AZURE_AI_PRICE_INPUT_USD: "0.4",
    AZURE_AI_PRICE_OUTPUT_USD: "1.6",
    AZURE_AI_TPM: "1000",
    AZURE_AI_TASKS: "idea.critique",
  },
  Object.keys(AI_TASKS),
);
if (!parsed.ok) throw new Error(parsed.reason);
const config = parsed.config;

const claudeAnswer = { model: "claude-haiku-5-5", content: [{ type: "text", text: "från Claude" }] };
function claude() {
  const create = jest.fn().mockResolvedValue(claudeAnswer);
  return { client: { messages: { create } } as unknown as AnthropicSdk, create };
}
const params = { model: "claude-haiku-5-5", max_tokens: 100, system: "Kritikern.", messages: [{ role: "user" as const, content: "hej" }] };

afterEach(() => jest.restoreAllMocks());

describe("Azure falls back to Claude (#732)", () => {
  it("answers from Azure when Azure answers, with the untrusted-content rule in the system prompt", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "från Azure" } }], usage: { prompt_tokens: 5, completion_tokens: 2 } }), { status: 200 }),
    );
    const { client, create } = claude();
    const res = (await withAzureFallback(config, client).messages.create(params)) as AnthropicSdk.Message;
    expect(res.model).toBe("azure:small");
    expect(create).not.toHaveBeenCalled();
    const sent = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(sent.messages[0].role).toBe("system");
    expect(sent.messages[0].content.length).toBeGreaterThan("Kritikern.".length);
  });

  it("asks Claude and backs off on Azure's quota (429)", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(new Response("Too Many Requests", { status: 429 }));
    const { client, create } = claude();
    const res = await withAzureFallback(config, client).messages.create(params);
    expect(res).toBe(claudeAnswer);
    expect(create).toHaveBeenCalledTimes(1);
    expect(redisPub.set).toHaveBeenCalledWith("ai:azure:backoff", "429", "EX", 60);
  });

  it("asks Claude when Azure can't be reached", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));
    const { client, create } = claude();
    expect(await withAzureFallback(config, client).messages.create(params)).toBe(claudeAnswer);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("sends web search straight to Claude without calling Azure", async () => {
    const fetchMock = jest.spyOn(global, "fetch");
    const { client, create } = claude();
    await withAzureFallback(config, client).messages.create({ ...params, tools: [{ type: "web_search_20250305", name: "web_search" }] } as never);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });
});
