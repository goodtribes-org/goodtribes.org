// Real-Postgres coverage for the AI log (AI-motorns plan steg 2, #497): a
// charged call writes an AiCall row with its real cost and the project's SPEND
// row points at it; a failed call is logged at no cost; a refused request is
// logged as BLOCKED with the reason.
import type AnthropicSdk from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { getAiClientFor, withSpendMetering } from "@/lib/aiMode";

const s = `${process.pid}-ai-call-log`;

async function eventually<T>(read: () => Promise<T | null | undefined>, timeoutMs = 5000): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const v = await read();
    if (v) return v;
    if (Date.now() > until) throw new Error("timed out waiting for the log row");
    await new Promise((r) => setTimeout(r, 50));
  }
}

function fakeClient(create: jest.Mock): AnthropicSdk {
  return { messages: { create } } as unknown as AnthropicSdk;
}

describe("AiCall log (integration)", () => {
  it("logs a charged call with its cost and links the project's SPEND row to it", async () => {
    const user = await prisma.user.create({ data: { email: `u-${s}@test.goodtribes.org`, name: "U" } });
    const project = await prisma.project.create({ data: { slug: `ai-call-${s}`, title: "AI-loggen", ownerId: user.id, tags: [], sdgGoals: [] } });
    try {
      const create = jest.fn().mockResolvedValue({
        content: [],
        usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 100, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 1 } },
      });
      const client = withSpendMetering(fakeClient(create), { projectId: project.id, feature: "mindmap", task: "mindmap.generate", initiator: "USER", userId: user.id });
      await client.messages.create({ model: "claude-haiku-4-5", max_tokens: 10, messages: [] });

      const spend = await eventually(() => prisma.aiCreditEntry.findFirst({ where: { projectId: project.id, kind: "SPEND" } }));
      const call = await prisma.aiCall.findUniqueOrThrow({ where: { id: spend.aiCallId! } });
      // Haiku 4.5: 1000×1 + 200×5 + 100×0.1 = 2010, plus one web search 10 000 (micro-dollars).
      expect(call).toMatchObject({
        projectId: project.id, userId: user.id, task: "mindmap.generate", feature: "mindmap", initiator: "USER",
        agentRole: "idea-developer", provider: "anthropic", model: "claude-haiku-4-5",
        inputTokens: 1000, outputTokens: 200, cacheReadTokens: 100, webSearches: 1,
        costMicroUsd: 12010, outcome: "OK", chargedTo: "project",
      });
      expect(spend.amountMicroUsd).toBe(-12010);
      expect(call.latencyMs).not.toBeNull();
    } finally {
      await prisma.aiCall.deleteMany({ where: { projectId: project.id } });
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("logs a failed call at no cost and charges nothing", async () => {
    const user = await prisma.user.create({ data: { email: `f-${s}@test.goodtribes.org`, name: "F" } });
    try {
      const create = jest.fn().mockRejectedValue(new Error("overloaded"));
      const client = withSpendMetering(fakeClient(create), { projectId: null, feature: "dream-conversation", task: "dream.reply", initiator: "USER", userId: user.id });
      await expect(client.messages.create({ model: "claude-sonnet-4-6", max_tokens: 10, messages: [] })).rejects.toThrow("overloaded");
      const call = await eventually(() => prisma.aiCall.findFirst({ where: { userId: user.id } }));
      expect(call).toMatchObject({ task: "dream.reply", outcome: "FAILED", costMicroUsd: 0, projectId: null, chargedTo: null });
    } finally {
      await prisma.aiCall.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("logs a refused request as BLOCKED with the reason", async () => {
    const user = await prisma.user.create({ data: { email: `b-${s}@test.goodtribes.org`, name: "B" } });
    const saved = { key: process.env.ANTHROPIC_API_KEY, provider: process.env.AI_PROVIDER };
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.AI_PROVIDER;
    try {
      await expect(getAiClientFor({ task: "kanban.task-estimate", initiator: "USER", kind: "assist", userId: user.id, projectId: null })).resolves.toEqual({ ok: false, reason: "not_configured" });
      const call = await eventually(() => prisma.aiCall.findFirst({ where: { userId: user.id } }));
      expect(call).toMatchObject({ task: "kanban.task-estimate", feature: "task-estimate", outcome: "BLOCKED", blockReason: "not_configured", costMicroUsd: 0 });
    } finally {
      if (saved.key !== undefined) process.env.ANTHROPIC_API_KEY = saved.key;
      if (saved.provider !== undefined) process.env.AI_PROVIDER = saved.provider;
      await prisma.aiCall.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
