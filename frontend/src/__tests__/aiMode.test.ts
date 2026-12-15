import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";

const projectFindUnique = jest.fn();
const phaseFindUnique = jest.fn();
const stepFindUnique = jest.fn();
const toolFindUnique = jest.fn();
const createAnthropicClient = jest.fn();
const checkAiRateLimit = jest.fn();
const peekAiRateLimit = jest.fn();
const hasAiCredits = jest.fn();
const checkAiProjectCallLimit = jest.fn();
const recordAiCreditSpend = jest.fn();
const recordAiSiteSpend = jest.fn();
const spentSinceMicro = jest.fn();
const checkAiLimits = jest.fn();
let callSeq = 0;
const recordAiCall = jest.fn(async () => `call-${++callSeq}`);
let aiEnabled = true;

jest.mock("../lib/prisma", () => ({
  prisma: {
    project: { findUnique: (...a: unknown[]) => projectFindUnique(...a) },
    projectPhaseAiSetting: { findUnique: (...a: unknown[]) => phaseFindUnique(...a) },
    projectStepAiSetting: { findUnique: (...a: unknown[]) => stepFindUnique(...a) },
    toolAiPreference: { findUnique: (...a: unknown[]) => toolFindUnique(...a) },
  },
}));
jest.mock("../lib/anthropic", () => ({
  isAiEnabled: () => aiEnabled,
  isAiTemporarilyUnavailable: async () => false,
  checkAiRateLimit: (...a: unknown[]) => checkAiRateLimit(...a),
  peekAiRateLimit: (...a: unknown[]) => peekAiRateLimit(...a),
  checkAiProjectCallLimit: (...a: unknown[]) => checkAiProjectCallLimit(...a),
  recordAiSiteSpend: (...a: unknown[]) => recordAiSiteSpend(...a),
  createAnthropicClient: (...a: unknown[]) => createAnthropicClient(...a),
}));

jest.mock("../lib/aiCredits", () => ({
  hasCreditsFor: (...a: unknown[]) => hasAiCredits(...a),
  recordCreditSpend: (...a: unknown[]) => recordAiCreditSpend(...a),
}));

jest.mock("../lib/aiCallLog", () => ({
  recordAiCall: (...a: unknown[]) => (recordAiCall as (...x: unknown[]) => Promise<string>)(...a),
  chargedToFor: (target: { account: string } | null) =>
    target ? ({ PROJECT: "project", INTRO_POOL: "intro-pool", PLATFORM_POOL: "platform-pool" } as Record<string, string>)[target.account] : "site",
  spentSinceMicro: (...a: unknown[]) => spentSinceMicro(...a),
}));

jest.mock("../lib/aiLimits", () => ({ checkAiLimits: (...a: unknown[]) => checkAiLimits(...a) }));

import { countsTowardHourlyLimit, commonGateReason, getAiClientFor, isAiCallAllowed, resolveAiModeFrom } from "../lib/aiMode";
import { TASK_MODEL } from "../lib/aiModels";

describe("isAiCallAllowed", () => {
  it("AGENT allows everything, ASSIST only assist calls, MANUAL nothing", () => {
    expect(isAiCallAllowed("AGENT", "agent")).toBe(true);
    expect(isAiCallAllowed("AGENT", "assist")).toBe(true);
    expect(isAiCallAllowed("ASSIST", "agent")).toBe(false);
    expect(isAiCallAllowed("ASSIST", "assist")).toBe(true);
    expect(isAiCallAllowed("MANUAL", "agent")).toBe(false);
    expect(isAiCallAllowed("MANUAL", "assist")).toBe(false);
  });
});

describe("resolveAiModeFrom", () => {
  it("the most specific level wins: step → tool → phase → project", () => {
    const all = { step: "MANUAL", tool: "ASSIST", phase: "AGENT", project: "ASSIST" } as const;
    expect(resolveAiModeFrom(all, "mindmap")).toEqual({ mode: "MANUAL", source: "step" });
    expect(resolveAiModeFrom({ ...all, step: null }, "mindmap")).toEqual({ mode: "ASSIST", source: "tool" });
    expect(resolveAiModeFrom({ ...all, step: null, tool: null }, "mindmap")).toEqual({ mode: "AGENT", source: "phase" });
    expect(resolveAiModeFrom({ project: "MANUAL" }, "mindmap")).toEqual({ mode: "MANUAL", source: "project" });
  });

  it("features without a tool setting skip the tool level", () => {
    expect(resolveAiModeFrom({ phase: "ASSIST", project: "AGENT" }, "translation")).toEqual({ mode: "ASSIST", source: "phase" });
  });

  describe("legacy projects (no project mode) behave exactly as before AI modes", () => {
    it("tools that never read their setting keep running unconditionally", () => {
      for (const feature of ["mindmap", "task-estimate", "maturity-report", "network-insights", "ai-thread-reply", "sdg-suggestion", "translation"] as const) {
        const r = resolveAiModeFrom({}, feature);
        expect(r).toEqual({ mode: "AGENT", source: "legacy" });
      }
    });

    it("a stray tool row for such a tool is still ignored, as before", () => {
      expect(resolveAiModeFrom({ tool: "MANUAL" }, "mindmap")).toEqual({ mode: "AGENT", source: "legacy" });
    });

    it("kanban-agent and funding-applications still need an explicit AGENT row for agent work", () => {
      for (const feature of ["kanban-agent", "funding-applications"] as const) {
        const none = resolveAiModeFrom({}, feature);
        expect(isAiCallAllowed(none.mode, "agent")).toBe(false);
        expect(resolveAiModeFrom({ tool: "AGENT" }, feature)).toEqual({ mode: "AGENT", source: "tool" });
        expect(isAiCallAllowed(resolveAiModeFrom({ tool: "MANUAL" }, feature).mode, "agent")).toBe(false);
      }
    });
  });

  it("in a project with a mode, every tool row counts", () => {
    expect(resolveAiModeFrom({ tool: "MANUAL", project: "AGENT" }, "mindmap")).toEqual({ mode: "MANUAL", source: "tool" });
  });
});

describe("getAiClientFor", () => {
  const fakeClient = { messages: { create: jest.fn() } };

  beforeEach(() => {
    aiEnabled = true;
    [projectFindUnique, phaseFindUnique, stepFindUnique, toolFindUnique, createAnthropicClient, checkAiRateLimit, peekAiRateLimit, hasAiCredits, checkAiProjectCallLimit, recordAiCreditSpend, recordAiSiteSpend, spentSinceMicro, checkAiLimits].forEach((m) => m.mockReset());
    recordAiCall.mockClear();
    callSeq = 0;
    fakeClient.messages.create.mockReset();
    hasAiCredits.mockResolvedValue(true);
    checkAiProjectCallLimit.mockResolvedValue(true);
    phaseFindUnique.mockResolvedValue(null);
    stepFindUnique.mockResolvedValue(null);
    toolFindUnique.mockResolvedValue(null);
    checkAiRateLimit.mockResolvedValue(true);
    peekAiRateLimit.mockResolvedValue(true);
    spentSinceMicro.mockResolvedValue(0);
    checkAiLimits.mockResolvedValue(null);
    createAnthropicClient.mockResolvedValue(fakeClient);
  });

  it("MANUAL never creates a client and never spends rate-limit quota", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "MANUAL", phase: "IDEA" });
    for (const kind of ["agent", "assist"] as const) {
      const r = await getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind, userId: "u1", projectId: "p1" });
      expect(r).toEqual({ ok: false, reason: "mode", mode: "MANUAL" });
    }
    expect(createAnthropicClient).not.toHaveBeenCalled();
    expect(checkAiRateLimit).not.toHaveBeenCalled();
  });

  it("a MANUAL step overrides an AGENT project", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    stepFindUnique.mockResolvedValue({ aiMode: "MANUAL" });
    const r = await getAiClientFor({ task: "idea.sdg-suggestion", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1", stepKey: "ai_reviewed" });
    expect(r.ok).toBe(false);
    expect(createAnthropicClient).not.toHaveBeenCalled();
  });

  it("ASSIST blocks agent work but allows assist calls", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "ASSIST", phase: "IDEA" });
    await expect(getAiClientFor({ task: "kanban.agent-run", initiator: "USER", kind: "agent", userId: "u1", projectId: "p1" })).resolves.toMatchObject({ ok: false, reason: "mode" });
    await expect(getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" })).resolves.toMatchObject({ ok: true, mode: "ASSIST" });
    expect(createAnthropicClient).toHaveBeenCalledTimes(1);
  });

  it("looks up the phase setting by display phase (SPRINT counts as IDEA)", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "SPRINT" });
    await getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    expect(phaseFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projectId_phase: { projectId: "p1", phase: "IDEA" } } }),
    );
  });

  it("reports rate limiting without creating a client", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    checkAiRateLimit.mockResolvedValue(false);
    await expect(getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" })).resolves.toMatchObject({ ok: false, reason: "rate_limited" });
    expect(createAnthropicClient).not.toHaveBeenCalled();
  });

  it("only what a person asks for counts toward the hourly limit (#571)", () => {
    expect(countsTowardHourlyLimit({ userId: "u1", initiator: "USER" })).toBe(true);
    expect(countsTowardHourlyLimit({ userId: "u1", initiator: "BACKGROUND" })).toBe(false);
    expect(countsTowardHourlyLimit({ userId: "u1", initiator: "AGENT" })).toBe(false);
    expect(countsTowardHourlyLimit({ userId: null, initiator: "USER" })).toBe(false);
  });

  it("a probe asks the hourly limit without taking a place (#571)", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    peekAiRateLimit.mockResolvedValue(false);
    await expect(getAiClientFor({ task: "dream.create-project", initiator: "USER", kind: "assist", userId: "u1", projectId: null, probe: true })).resolves.toMatchObject({ ok: false, reason: "rate_limited" });
    expect(peekAiRateLimit).toHaveBeenCalledWith("u1");
    expect(checkAiRateLimit).not.toHaveBeenCalled();
    await getAiClientFor({ task: "dream.create-project", initiator: "USER", kind: "assist", userId: "u1", projectId: null });
    expect(checkAiRateLimit).toHaveBeenCalledWith("u1");
  });

  it("stops a project that has used up its AI credits, without creating a client", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    hasAiCredits.mockResolvedValue(false);
    await expect(getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" })).resolves.toMatchObject({ ok: false, reason: "budget_exceeded" });
    expect(hasAiCredits).toHaveBeenCalledWith({ account: "PROJECT", projectId: "p1" });
    expect(createAnthropicClient).not.toHaveBeenCalled();
  });

  it("the runaway-loop call limit also stops the project", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    checkAiProjectCallLimit.mockResolvedValue(false);
    await expect(getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" })).resolves.toMatchObject({ ok: false, reason: "budget_exceeded" });
    expect(createAnthropicClient).not.toHaveBeenCalled();
  });

  it("charges each call's real cost to the project, per call, not per gate", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    fakeClient.messages.create.mockResolvedValue({ usage: { input_tokens: 1000, output_tokens: 200 } });
    const gate = await getAiClientFor({ task: "idea.gate-brief", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    if (!gate.ok) throw new Error("expected ok");
    // The task's own tier (standard), then a cheaper one asked for by the call site (steg 10).
    await gate.client.messages.create({ model: TASK_MODEL, max_tokens: 100, messages: [] });
    await gate.client.messages.create({ model: "fast", max_tokens: 100, messages: [] });
    await new Promise((r) => setImmediate(r));
    // Sonnet 5.5 1000×2 + 200×10 = 4000; Haiku 5.5 1000×0.1 + 200×0.5 = 200 (micro-dollars)
    // Each SPEND row points at its AiCall row (#497).
    const p1 = { account: "PROJECT", projectId: "p1" };
    expect(recordAiCreditSpend.mock.calls).toEqual([[p1, 4000, "critique", "call-1"], [p1, 200, "critique", "call-2"]]);
    expect(recordAiCall.mock.calls.map((c) => [(c as unknown[])[0], (c as unknown[])[1]])).toEqual([
      [{ task: "idea.gate-brief", initiator: "USER", jobId: undefined, projectId: "p1", userId: "u1" }, expect.objectContaining({ outcome: "OK", model: "claude-sonnet-5-5", costMicroUsd: 4000, chargedTo: "project" })],
      [expect.objectContaining({ task: "idea.gate-brief" }), expect.objectContaining({ outcome: "OK", model: "claude-haiku-5-5", costMicroUsd: 200 })],
    ]);
    // …and every call counts against the site's monthly cap too (#370).
    expect(recordAiSiteSpend.mock.calls).toEqual([[4000], [200]]);
  });

  it("returns the SDK's result unchanged and doesn't charge a failed call", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    const response = { usage: { input_tokens: 10, output_tokens: 10 }, content: [] };
    fakeClient.messages.create.mockResolvedValueOnce(response).mockRejectedValueOnce(new Error("boom"));
    const gate = await getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    if (!gate.ok) throw new Error("expected ok");
    await expect(gate.client.messages.create({ model: TASK_MODEL, max_tokens: 1, messages: [] })).resolves.toBe(response);
    await expect(gate.client.messages.create({ model: TASK_MODEL, max_tokens: 1, messages: [] })).rejects.toThrow("boom");
    await new Promise((r) => setImmediate(r));
    expect(recordAiCreditSpend).toHaveBeenCalledTimes(1);
    // …but the failure is logged, with no cost.
    expect(recordAiCall).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ outcome: "FAILED", model: "claude-haiku-5-5" }));
    expect((recordAiCall.mock.calls.at(-1) as unknown[])[1]).not.toHaveProperty("costMicroUsd");
  });

  it("a call without a project is charged to the introduction pool (steg 5)", async () => {
    fakeClient.messages.create.mockResolvedValue({ usage: { input_tokens: 10, output_tokens: 10 } });
    const gate = await getAiClientFor({ task: "project.translation", initiator: "USER", kind: "agent", userId: null, projectId: null });
    if (!gate.ok) throw new Error("expected ok");
    await gate.client.messages.create({ model: TASK_MODEL, max_tokens: 1, messages: [] });
    await new Promise((r) => setImmediate(r));
    expect(hasAiCredits).toHaveBeenCalledWith({ account: "INTRO_POOL" });
    expect(recordAiCreditSpend).toHaveBeenCalledWith({ account: "INTRO_POOL" }, 120, "translation", "call-1");
    expect(recordAiCall).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ chargedTo: "intro-pool" }));
    expect(recordAiSiteSpend).toHaveBeenCalledTimes(1);
  });

  it("charges the task's payer: the platform pool for funding calls, the intro pool for the dream even with a project", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    await getAiClientFor({ task: "funding-call.suggest-fields", initiator: "USER", kind: "assist", userId: "u1", projectId: null });
    await getAiClientFor({ task: "dream.reply", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    expect(hasAiCredits.mock.calls).toEqual([[{ account: "PLATFORM_POOL" }], [{ account: "INTRO_POOL" }]]);
  });

  it("an empty pool refuses the call and says which pool", async () => {
    hasAiCredits.mockResolvedValue(false);
    await expect(getAiClientFor({ task: "dream.reply", initiator: "USER", kind: "assist", userId: "u1", projectId: null })).resolves.toEqual({ ok: false, reason: "budget_exceeded", mode: "AGENT", pool: "INTRO_POOL" });
    expect(createAnthropicClient).not.toHaveBeenCalled();
  });

  it("the coach charges the account it names (steg 6): the page's project after the Idé phase", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "PILOT" });
    fakeClient.messages.create.mockResolvedValue({ usage: { input_tokens: 10, output_tokens: 10 } });
    const gate = await getAiClientFor({ task: "coach.turn", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1", chargeTo: { account: "PROJECT", projectId: "p1" } });
    if (!gate.ok) throw new Error("expected ok");
    await gate.client.messages.create({ model: TASK_MODEL, max_tokens: 1, messages: [] });
    await new Promise((r) => setImmediate(r));
    expect(hasAiCredits).toHaveBeenCalledWith({ account: "PROJECT", projectId: "p1" });
    expect(recordAiCreditSpend).toHaveBeenCalledWith({ account: "PROJECT", projectId: "p1" }, 120, "coach", "call-1");
    expect(recordAiCall).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ chargedTo: "project" }));
    expect(spentSinceMicro).not.toHaveBeenCalled();
  });

  it("the coach without a project charges the introduction pool, within the person's daily limit", async () => {
    spentSinceMicro.mockResolvedValue(150_000); // 15 of 20 credits today
    fakeClient.messages.create.mockResolvedValue({ usage: { input_tokens: 10, output_tokens: 10 } });
    const gate = await getAiClientFor({ task: "coach.turn", initiator: "USER", kind: "assist", userId: "u1", projectId: null, chargeTo: { account: "INTRO_POOL" }, dailyLimit: true });
    if (!gate.ok) throw new Error("expected ok");
    await gate.client.messages.create({ model: TASK_MODEL, max_tokens: 1, messages: [] });
    await new Promise((r) => setImmediate(r));
    expect(spentSinceMicro).toHaveBeenCalledWith("u1", "coach.turn", "intro-pool", expect.any(Date));
    expect(recordAiCreditSpend).toHaveBeenCalledWith({ account: "INTRO_POOL" }, 120, "coach", "call-1");
  });

  it("a reached daily limit refuses with daily_limit before any call is made", async () => {
    spentSinceMicro.mockResolvedValue(200_000); // 20 credits
    await expect(getAiClientFor({ task: "coach.turn", initiator: "USER", kind: "assist", userId: "u1", projectId: null, chargeTo: { account: "INTRO_POOL" }, dailyLimit: true })).resolves.toEqual({ ok: false, reason: "daily_limit", mode: "AGENT" });
    expect(createAnthropicClient).not.toHaveBeenCalled();
    expect(recordAiCall).toHaveBeenCalledWith(expect.anything(), { outcome: "BLOCKED", blockReason: "daily_limit" });
  });

  it("a limit within the account (steg 8) refuses with its own reason, after the balance check, and makes no call", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    checkAiLimits.mockResolvedValue("person_share");
    await expect(getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" })).resolves.toEqual({ ok: false, reason: "person_share", mode: "AGENT" });
    expect(checkAiLimits).toHaveBeenCalledWith({ account: "PROJECT", projectId: "p1" }, "USER", "u1");
    expect(hasAiCredits).toHaveBeenCalled();
    expect(createAnthropicClient).not.toHaveBeenCalled();
    expect(recordAiCall).toHaveBeenCalledWith(expect.anything(), { outcome: "BLOCKED", blockReason: "person_share" });
  });

  it("no limit is read when the mode or an empty balance already refuses", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "MANUAL", phase: "IDEA" });
    await getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    projectFindUnique.mockResolvedValue({ aiMode: "AGENT", phase: "IDEA" });
    hasAiCredits.mockResolvedValue(false);
    await getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    expect(checkAiLimits).not.toHaveBeenCalled();
  });

  it("commonGateReason shows the new reasons as the old ones", () => {
    expect(commonGateReason("person_share")).toBe("budget_exceeded");
    expect(commonGateReason("background_share")).toBe("budget_exceeded");
    expect(commonGateReason("intro_person_month")).toBe("budget_exceeded");
    expect(commonGateReason("daily_limit")).toBe("rate_limited");
    expect(commonGateReason("mode")).toBe("mode");
  });

  it("a project on MANUAL stops the coach on its page", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "MANUAL", phase: "PILOT" });
    await expect(getAiClientFor({ task: "coach.turn", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1", chargeTo: { account: "PROJECT", projectId: "p1" } })).resolves.toMatchObject({ ok: false, reason: "mode" });
    expect(hasAiCredits).not.toHaveBeenCalled();
  });

  it("MANUAL doesn't spend the project's budget either", async () => {
    projectFindUnique.mockResolvedValue({ aiMode: "MANUAL", phase: "IDEA" });
    await getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" });
    expect(hasAiCredits).not.toHaveBeenCalled();
    // A refused request is logged as BLOCKED with the reason (#497).
    expect(recordAiCall).toHaveBeenCalledWith(
      { task: "mindmap.generate", initiator: "USER", jobId: undefined, projectId: "p1", userId: "u1" },
      { outcome: "BLOCKED", blockReason: "mode" },
    );
  });

  it("returns not_configured before touching the database when AI is off", async () => {
    aiEnabled = false;
    await expect(getAiClientFor({ task: "mindmap.generate", initiator: "USER", kind: "assist", userId: "u1", projectId: "p1" })).resolves.toEqual({ ok: false, reason: "not_configured" });
    expect(projectFindUnique).not.toHaveBeenCalled();
  });

  it("calls without a project only need configuration; system jobs skip the rate limit", async () => {
    await expect(getAiClientFor({ task: "project.translation", initiator: "USER", kind: "agent", userId: null, projectId: null })).resolves.toMatchObject({ ok: true });
    expect(projectFindUnique).not.toHaveBeenCalled();
    expect(checkAiRateLimit).not.toHaveBeenCalled();
  });
});

// Static guard: every AI call must go through getAiClientFor. Fails if any
// file other than lib/anthropic.ts / lib/aiMode.ts creates a client, imports
// the SDK at runtime, or calls the Anthropic HTTP API directly.
describe("no AI call bypasses the gate", () => {
  const srcDir = path.join(__dirname, "..");
  // The cost watch (#734) calls api.anthropic.com only for the Admin API's
  // cost report, never a model; the test below holds it to that.
  const costWatch = path.join(srcDir, "lib", "aiCostWatch.ts");
  const allowed = new Set([path.join(srcDir, "lib", "anthropic.ts"), path.join(srcDir, "lib", "aiMode.ts"), costWatch]);

  it("the cost watch only reads the cost report", () => {
    const src = readFileSync(costWatch, "utf8");
    const urls = src.match(/https:\/\/api\.anthropic\.com\/[^`"'?$]*/g) ?? [];
    expect(urls).toEqual(["https://api.anthropic.com/v1/organizations/cost_report"]);
    expect(src).not.toMatch(/createAnthropicClient|getAnthropicClient|@anthropic-ai\/sdk/);
  });

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (full === __dirname) return [];
      if (statSync(full).isDirectory()) return walk(full);
      return /\.(ts|tsx)$/.test(name) ? [full] : [];
    });
  }

  it("only the gate touches the client", () => {
    const offenders = walk(srcDir)
      .filter((f) => !allowed.has(f))
      .filter((f) => {
        const src = readFileSync(f, "utf8");
        return (
          /createAnthropicClient|getAnthropicClient|checkAiRateLimit/.test(src) ||
          /api\.anthropic\.com/.test(src) ||
          // A type-only import of the SDK is harmless; a runtime one isn't.
          /import\s+(?!type\b)[^;]*from\s+["']@anthropic-ai\/sdk["']/.test(src) ||
          /import\(\s*["']@anthropic-ai\/sdk["']\s*\)/.test(src)
        );
      })
      .map((f) => path.relative(srcDir, f));
    expect(offenders).toEqual([]);
  });
});
