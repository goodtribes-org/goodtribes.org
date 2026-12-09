// Batch-kön (#585) against a real Postgres. The AI is a fake: an ordinary
// client for calls made at once and a batch client whose batches end when the
// test says so. Everything else is real: the gate's checks, the request as
// the gate prepares it, the charge to the project's credits and the log, and
// the agents' continuation that makes the suggestion.
import type AnthropicSdk from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({ redisPub: { get: async () => null, incr: async () => 1, expire: async () => 1, exists: async () => 0 }, publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));

const answer = (model: string): AnthropicSdk.Message =>
  ({
    id: "msg_1",
    type: "message",
    role: "assistant",
    model,
    stop_reason: "tool_use",
    stop_sequence: null,
    content: [{ type: "tool_use", id: "tu_1", name: "sammanfattning", input: { points: [{ text: "Vi testar skolorna först", quote: "testa skolorna först" }] } }],
    usage: { input_tokens: 1_000_000, output_tokens: 0 },
  }) as unknown as AnthropicSdk.Message;

const mockCreate = jest.fn(async (params: { model: string }) => answer(params.model));
type BatchRequest = { custom_id: string; params: AnthropicSdk.MessageCreateParamsNonStreaming };
const batches: {
  created: BatchRequest[][];
  status: "in_progress" | "ended";
  results: unknown[];
  create: jest.Mock<Promise<{ id: string }>, [{ requests: BatchRequest[] }]>;
} = {
  created: [],
  status: "in_progress",
  results: [],
  create: jest.fn(async ({ requests }: { requests: BatchRequest[] }): Promise<{ id: string }> => {
    batches.created.push(requests);
    return { id: `msgbatch_${batches.created.length}` };
  }),
};
jest.mock("../../lib/anthropic", () => {
  const actual = jest.requireActual("../../lib/anthropic");
  const client = { messages: { create: (p: { model: string }) => mockCreate(p) } };
  return {
    ...actual,
    aiProvider: () => "anthropic",
    isAiEnabled: () => true,
    isAiTemporarilyUnavailable: async () => false,
    checkAiProjectCallLimit: async () => true,
    recordAiSiteSpend: async () => {},
    createAnthropicClient: async () => client,
    createAnthropicBatchClient: async () => ({
      messages: {
        create: (p: { model: string }) => mockCreate(p),
        batches: {
          create: batches.create,
          retrieve: async () => ({ processing_status: batches.status }),
          results: async () =>
            (async function* () {
              for (const r of batches.results) yield r;
            })(),
        },
      },
    }),
  };
});

import { handleSummaryAnswer } from "@/lib/projectAgents";
import { hasPendingAiBatch, resetAiBatchFlagCache, retryAiBatchRequest, runOrQueue } from "@/lib/aiBatch";
import { processAiBatches } from "@/lib/aiBatchSweep";
import { resetBackgroundBrakeCache } from "@/lib/aiJobs";
import { modelForTier } from "@/lib/aiModels";
import { AI_BATCH_MAX_ATTEMPTS } from "@/lib/aiBatchRules";

const s = `${process.pid}-aibatch`;
const PARAMS = {
  model: "claude-sonnet-5-5",
  max_tokens: 1200,
  system: "Sammanfatta.",
  tools: [{ name: "sammanfattning", input_schema: { type: "object" as const, properties: {} } }],
  tool_choice: { type: "tool" as const, name: "sammanfattning" },
  messages: [{ role: "user" as const, content: "Inlägg" }],
};
const POSTS = "#allmänt Ada: vi borde testa skolorna först";

describe("the batch queue (integration)", () => {
  let userId = "";
  let projectId = "";
  const req = () => ({ task: "agent.summarize-discussion" as const, initiator: "AGENT" as const, jobId: `agent:summary:${projectId}:test`, kind: "assist" as const, userId: null, projectId, language: "project" as const });
  const handler = { name: "agent.summary" as const, run: handleSummaryAnswer };
  const payload = () => ({ projectId, posts: POSTS, count: 15 });
  const setFlag = async (key: string, on: boolean) => {
    if (on) await prisma.featureFlag.upsert({ where: { key }, create: { key, state: "ON" }, update: { state: "ON" } });
    else await prisma.featureFlag.deleteMany({ where: { key } });
    resetAiBatchFlagCache();
    resetBackgroundBrakeCache();
  };

  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `lead-${s}@test.goodtribes.org`, name: "Lead" } });
    userId = user.id;
    const project = await prisma.project.create({ data: { slug: `aibatch-${s}`, title: "Batch", ownerId: userId, tags: [], sdgGoals: [], aiMode: "AGENT" } });
    projectId = project.id;
  });

  beforeEach(async () => {
    mockCreate.mockClear();
    batches.create.mockClear();
    batches.created = [];
    batches.status = "in_progress";
    batches.results = [];
    await prisma.aiBatchRequest.deleteMany({ where: { projectId } });
    await prisma.agentSuggestion.deleteMany({ where: { projectId } });
    await prisma.aiCreditEntry.deleteMany({ where: { projectId, kind: "SPEND" } });
    await prisma.aiCall.deleteMany({ where: { projectId } });
    await setFlag("ai-background-stop", false);
  });

  afterAll(async () => {
    await prisma.featureFlag.deleteMany({ where: { key: { in: ["ai-batch", "ai-background-stop"] } } });
    await prisma.aiBatchRequest.deleteMany({ where: { projectId } });
    await prisma.agentSuggestion.deleteMany({ where: { projectId } });
    await prisma.aiCreditEntry.deleteMany({ where: { projectId } });
    await prisma.aiCall.deleteMany({ where: { projectId } });
    await prisma.project.delete({ where: { id: projectId } }).catch(() => {});
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  });

  it("with the flag off the call is made at once, at full price, and the continuation runs", async () => {
    await setFlag("ai-batch", false);
    const r = await runOrQueue(req(), PARAMS, handler, payload());
    expect(r).toEqual({ status: "done", made: 1 });
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(await prisma.aiBatchRequest.count({ where: { projectId } })).toBe(0);
    expect(await prisma.agentSuggestion.count({ where: { projectId, kind: "SUMMARY" } })).toBe(1);
    const call = await prisma.aiCall.findFirstOrThrow({ where: { projectId, outcome: "OK" } });
    expect(call.viaBatch).toBe(false);
  });

  it("with the flag on the call is queued as the gate prepares it, sent as a batch, and charged at half price when it ends", async () => {
    await setFlag("ai-batch", true);
    const r = await runOrQueue(req(), PARAMS, handler, payload());
    expect(r.status).toBe("queued");
    expect(mockCreate).not.toHaveBeenCalled();
    expect(await hasPendingAiBatch(projectId, "agent.summary")).toBe(true);
    const row = await prisma.aiBatchRequest.findFirstOrThrow({ where: { projectId } });
    const params = row.params as { model: string; system: string; tool_choice: { type: string } };
    // The task's tier decides the model, and the gate's rules are in the system prompt.
    expect(params.model).toBe(modelForTier("fast"));
    expect(params.system).toContain("Sammanfatta.");
    expect(params.system).toContain("user_content");
    expect(row.chargeTarget).toEqual({ account: "PROJECT", projectId });

    // First sweep: sent.
    expect(await processAiBatches()).toMatchObject({ submitted: 1, collected: 0 });
    expect(batches.created[0].map((x) => x.custom_id)).toEqual([row.id]);
    expect(await prisma.aiBatchRequest.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ status: "SUBMITTED", batchId: "msgbatch_1", attempts: 1 });

    // Still running: nothing happens.
    expect(await processAiBatches()).toMatchObject({ submitted: 0, collected: 0 });
    expect(await prisma.agentSuggestion.count({ where: { projectId } })).toBe(0);

    // Ended: charged, continued, done.
    batches.status = "ended";
    batches.results = [{ custom_id: row.id, result: { type: "succeeded", message: answer(params.model) } }];
    expect(await processAiBatches()).toMatchObject({ collected: 1 });
    const done = await prisma.aiBatchRequest.findUniqueOrThrow({ where: { id: row.id } });
    expect(done.status).toBe("DONE");
    expect(await prisma.agentSuggestion.count({ where: { projectId, kind: "SUMMARY", status: "OPEN" } })).toBe(1);
    const call = await prisma.aiCall.findUniqueOrThrow({ where: { id: done.aiCallId! } });
    expect(call).toMatchObject({ viaBatch: true, outcome: "OK", chargedTo: "project", initiator: "AGENT" });
    // 1M input tokens at the fast model's $0.10/MTok list price, halved.
    expect(call.costMicroUsd).toBe(50_000);
    const spend = await prisma.aiCreditEntry.findFirstOrThrow({ where: { aiCallId: call.id } });
    expect(spend).toMatchObject({ kind: "SPEND", projectId });
    expect(Math.abs(spend.amountMicroUsd)).toBe(50_000);

    // The same results again: nothing is charged or saved twice.
    expect(await processAiBatches()).toMatchObject({ collected: 0 });
    expect(await prisma.aiCall.count({ where: { projectId, outcome: "OK" } })).toBe(1);
    expect(await prisma.agentSuggestion.count({ where: { projectId } })).toBe(1);
  });

  it("an expired request is sent again, fails after the last send, and can be run again", async () => {
    await setFlag("ai-batch", true);
    await runOrQueue(req(), PARAMS, handler, payload());
    const row = await prisma.aiBatchRequest.findFirstOrThrow({ where: { projectId } });
    for (let n = 1; n <= AI_BATCH_MAX_ATTEMPTS; n++) {
      batches.status = "in_progress";
      await processAiBatches();
      const sent = await prisma.aiBatchRequest.findUniqueOrThrow({ where: { id: row.id } });
      expect(sent).toMatchObject({ status: "SUBMITTED", attempts: n });
      batches.status = "ended";
      batches.results = [{ custom_id: row.id, result: { type: "expired" } }];
      await processAiBatches();
    }
    const failed = await prisma.aiBatchRequest.findUniqueOrThrow({ where: { id: row.id } });
    expect(failed).toMatchObject({ status: "FAILED", resultType: "expired", aiCallId: null });
    expect(await prisma.agentSuggestion.count({ where: { projectId } })).toBe(0);
    expect(await prisma.aiCreditEntry.count({ where: { projectId, kind: "SPEND" } })).toBe(0);
    expect(await retryAiBatchRequest(row.id)).toBe(true);
    expect(await prisma.aiBatchRequest.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ status: "QUEUED", attempts: 0 });
  });

  it("the brake holds the queue; turning the flag off makes what's queued as ordinary calls", async () => {
    await setFlag("ai-batch", true);
    await runOrQueue(req(), PARAMS, handler, payload());
    await setFlag("ai-background-stop", true);
    expect(await processAiBatches()).toMatchObject({ submitted: 0, direct: 0 });
    expect(batches.create).not.toHaveBeenCalled();

    await setFlag("ai-background-stop", false);
    await setFlag("ai-batch", false);
    expect(await processAiBatches()).toMatchObject({ submitted: 0, direct: 1 });
    expect(mockCreate).toHaveBeenCalledTimes(1);
    const call = await prisma.aiCall.findFirstOrThrow({ where: { projectId, outcome: "OK" } });
    expect(call.viaBatch).toBe(false);
    expect(await prisma.agentSuggestion.count({ where: { projectId, kind: "SUMMARY" } })).toBe(1);
  });

  it("a project on MANUAL queues nothing", async () => {
    await setFlag("ai-batch", true);
    await prisma.project.update({ where: { id: projectId }, data: { aiMode: "MANUAL" } });
    try {
      expect(await runOrQueue(req(), PARAMS, handler, payload())).toEqual({ status: "blocked", reason: "mode" });
      expect(await prisma.aiBatchRequest.count({ where: { projectId } })).toBe(0);
    } finally {
      await prisma.project.update({ where: { id: projectId }, data: { aiMode: "AGENT" } });
    }
  });
});
