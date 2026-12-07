import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import type AnthropicSdk from "@anthropic-ai/sdk";
import { AI_TASKS, ADVANCED_TASKS, modelTierForTask, type AiTaskKey } from "../lib/aiTasks";
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/redis", () => ({}));
import { generateBasics } from "../lib/ideaFill";
import { modelForTier, resolveTier, TASK_MODEL, withTierModel, type AiModelTier } from "../lib/aiModels";

// The model tiers (AI-motorns plan steg 10, #520).

// Every task's model, locked so that moving a task to another tier is a
// deliberate change here. Steg 11 (#522, Niklas 2026-12-07: "Ja, flytta de
// fyra") moved idea.critique and uppstart.impact-model to fast; the basics,
// value proposition and impact model sub-calls ask for fast inside idea.fill.
const LOCKED: Record<AiTaskKey, string> = {
  "dream.guide-follow-up": "claude-haiku-5-5",
  "dream.reply": "claude-sonnet-5-5",
  "dream.create-project": "claude-sonnet-5-5",
  "idea.fill": "claude-sonnet-5-5",
  "idea.about-text": "claude-sonnet-5-5",
  "idea.interview-guide": "claude-sonnet-5-5",
  "idea.market-scan": "claude-sonnet-5-5",
  "idea.sdg-suggestion": "claude-haiku-5-5",
  "idea.critique": "claude-haiku-5-5",
  "idea.interview-synthesis": "claude-sonnet-5-5",
  "canvas.review": "claude-haiku-5-5",
  "canvas.sharpen-block": "claude-haiku-5-5",
  "canvas.iterate-block": "claude-sonnet-5-5",
  "mindmap.generate": "claude-haiku-5-5",
  "ideaverkstad.thread-reply": "claude-sonnet-5-5",
  "ideaverkstad.project-plan": "claude-sonnet-5-5",
  "phase.fill": "claude-sonnet-5-5",
  "uppstart.draft": "claude-sonnet-5-5",
  "uppstart.impact-model": "claude-haiku-5-5",
  "lansering.draft": "claude-sonnet-5-5",
  "lansering.pilot-summary": "claude-sonnet-5-5",
  "etablera.draft": "claude-sonnet-5-5",
  "skala.draft": "claude-sonnet-5-5",
  "impact.draft": "claude-sonnet-5-5",
  "idea.gate-brief": "claude-sonnet-5-5",
  "uppstart.gate-brief": "claude-sonnet-5-5",
  "lansering.gate-brief": "claude-sonnet-5-5",
  "etablera.gate-brief": "claude-sonnet-5-5",
  "skala.gate-brief": "claude-sonnet-5-5",
  "impact.next-step-brief": "claude-sonnet-5-5",
  "kanban.task-estimate": "claude-haiku-5-5",
  "kanban.first-tasks": "claude-sonnet-5-5",
  "kanban.agent-run": "claude-sonnet-5-5",
  "kanban.agent-revision": "claude-sonnet-5-5",
  "meeting.suggest": "claude-haiku-5-5",
  "agent.summarize-discussion": "claude-haiku-5-5",
  "agent.next-cards": "claude-sonnet-5-5",
  "maturity.report": "claude-sonnet-5-5",
  "maturity.scaling-plan": "claude-sonnet-5-5",
  "network.insights": "claude-sonnet-5-5",
  "project-update.draft": "claude-haiku-5-5",
  "project.translation": "claude-sonnet-5-5",
  "funding.application-draft": "claude-sonnet-5-5",
  "coach.turn": "claude-sonnet-5-5",
  "coach.write-offer": "claude-sonnet-5-5",
  "funding-call.suggest-fields": "claude-sonnet-5-5",
};

const SRC = path.join(__dirname, "..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return f === "__tests__" || f === "node_modules" ? [] : files(p);
    return /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

// The file without its comments, which may name models as examples.
const code = (f: string) => readFileSync(f, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n");

describe("model tiers (steg 10)", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });
  beforeEach(() => { for (const k of ["AI_MODEL_FAST", "AI_MODEL_SMART", "AI_MODEL_ADVANCED", "AI_ADVANCED_ENABLED"]) delete process.env[k]; });

  it("every task runs on the model it had when steg 10 shipped", () => {
    const actual = Object.fromEntries((Object.keys(AI_TASKS) as AiTaskKey[]).map((t) => [t, modelForTier(modelTierForTask(t))]));
    expect(actual).toEqual(LOCKED);
  });

  it("no call site names a model: only the registry imports the model IDs", () => {
    const offenders = files(SRC)
      .filter((f) => !/lib[\\/]aiModels\.ts$/.test(f))
      .filter((f) => /\bAI_MODEL_(SMART|FAST|TIERS)\b|["']claude-(haiku|sonnet|opus)-/.test(code(f)))
      .map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });

  it("a task marked advanced must be listed in ADVANCED_TASKS", () => {
    const unlisted = (Object.keys(AI_TASKS) as AiTaskKey[]).filter((t) => (AI_TASKS[t].tier as AiModelTier) === "advanced" && !ADVANCED_TASKS.includes(t));
    expect(unlisted).toEqual([]);
  });

  it("advanced falls back to standard until switched on, and the emergency switches still steer", () => {
    expect(modelForTier("advanced")).toBe("claude-sonnet-5-5");
    process.env.AI_ADVANCED_ENABLED = "1";
    expect(modelForTier("advanced")).toBe("claude-opus-5-5");
    process.env.AI_MODEL_ADVANCED = "claude-opus-5-1";
    expect(modelForTier("advanced")).toBe("claude-opus-5-1");
    process.env.AI_MODEL_SMART = "claude-sonnet-4-6";
    process.env.AI_MODEL_FAST = "claude-haiku-4-5";
    expect(modelForTier("standard")).toBe("claude-sonnet-4-6");
    expect(modelForTier("fast")).toBe("claude-haiku-4-5");
  });

  it("a call gets its task's tier or a cheaper one it asks for, never a dearer one", () => {
    expect(resolveTier(TASK_MODEL, "standard")).toBe("standard");
    expect(resolveTier("fast", "standard")).toBe("fast");
    expect(resolveTier("advanced", "standard")).toBe("standard");
    expect(resolveTier("standard", "fast")).toBe("fast");
    // A model ID from a call site is overruled by the registry.
    expect(resolveTier("claude-opus-5-5", "fast")).toBe("fast");
  });

  it("withTierModel sends the call to the resolved model", async () => {
    const create = jest.fn().mockResolvedValue({ content: [] });
    const client = withTierModel({ messages: { create } } as unknown as AnthropicSdk, "standard");
    await client.messages.create({ model: TASK_MODEL, max_tokens: 1, messages: [] });
    await client.messages.create({ model: "fast", max_tokens: 1, messages: [] });
    expect(create.mock.calls.map((c) => c[0].model)).toEqual(["claude-sonnet-5-5", "claude-haiku-5-5"]);
  });

  it("the basics step asks for the fast tier, and gets Haiku inside the standard idea.fill", async () => {
    const create = jest.fn().mockResolvedValue({ content: [] });
    const client = withTierModel({ messages: { create } } as unknown as AnthropicSdk, modelTierForTask("idea.fill"));
    await generateBasics(client, "Initiativtagare: en dröm");
    expect(create.mock.calls[0][0].model).toBe("claude-haiku-5-5");
  });
});
