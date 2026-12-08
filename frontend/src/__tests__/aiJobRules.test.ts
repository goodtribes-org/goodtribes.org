import { aiJobCaps, finalStatus, mergeSections, remainingSections, stopBeforeCall } from "@/lib/aiJobRules";

describe("AI job rules (steg 9)", () => {
  it("caps: the Idé fill gets more room than a phase fill, and env overrides", () => {
    expect(aiJobCaps("idea", {})).toEqual({ maxCalls: 25, maxCostMicroUsd: 600_000 });
    expect(aiJobCaps("uppstart", {})).toEqual({ maxCalls: 15, maxCostMicroUsd: 400_000 });
    expect(aiJobCaps("skala", { AI_JOB_PHASE_MAX_CREDITS: "10", AI_JOB_PHASE_MAX_CALLS: "3" })).toEqual({ maxCalls: 3, maxCostMicroUsd: 100_000 });
    expect(aiJobCaps("idea", { AI_JOB_IDEA_MAX_CREDITS: "nonsense" }).maxCostMicroUsd).toBe(600_000);
  });

  it("stops before a call: cancel first, then the brake, then the cost cap", () => {
    const base = { cancelRequested: false, paused: false, spentMicroUsd: 0, maxCostMicroUsd: 100 };
    expect(stopBeforeCall(base)).toBeNull();
    expect(stopBeforeCall({ ...base, spentMicroUsd: 100 })).toBe("cost_cap");
    expect(stopBeforeCall({ ...base, paused: true, spentMicroUsd: 100 })).toBe("paused");
    expect(stopBeforeCall({ ...base, cancelRequested: true, paused: true })).toBe("cancelled");
  });

  it("runs only what is still waiting, and a retry merges in", () => {
    const status = { a: "done", b: "running", c: "pending", d: "failed", e: "skipped" };
    expect(remainingSections(["a", "b", "c", "d", "e", "f"], status)).toEqual(["b", "c"]);
    expect(mergeSections(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
  });

  it("ends: a person or the brake cancels, a cap or a crash fails", () => {
    expect(finalStatus(null, false)).toBe("DONE");
    expect(finalStatus("cancelled", false)).toBe("CANCELLED");
    expect(finalStatus("paused", false)).toBe("CANCELLED");
    expect(finalStatus("cost_cap", false)).toBe("FAILED");
    expect(finalStatus(null, true)).toBe("FAILED");
  });
});
