import { buildUsageReport, formatCredits, median, outliers, parseMonth, shiftMonth, type UsageRow } from "@/lib/aiUsageReport";

jest.mock("../lib/prisma", () => ({ prisma: {} }));

const row = (o: Partial<UsageRow>): UsageRow => ({
  projectId: "p1", userId: "u1", task: "idea.fill", model: "claude-sonnet-5-5", initiator: "USER",
  chargedTo: "project", costMicroUsd: 10_000, outcome: "OK", blockReason: null, ...o,
});

describe("buildUsageReport (#499)", () => {
  it("is empty for a month with no calls", () => {
    expect(buildUsageReport([])).toMatchObject({ calls: 0, ok: 0, failed: 0, blocked: 0, costMicroUsd: 0, byProject: [], outlierPeople: [] });
  });

  it("counts outcomes and only made calls toward the spend", () => {
    const r = buildUsageReport([
      row({}),
      row({ outcome: "FAILED", costMicroUsd: 0 }),
      row({ outcome: "BLOCKED", costMicroUsd: 0, blockReason: "budget_exceeded" }),
      row({ outcome: "BLOCKED", costMicroUsd: 0, blockReason: "mode" }),
      row({ outcome: "BLOCKED", costMicroUsd: 0, blockReason: "mode" }),
    ]);
    expect(r).toMatchObject({ calls: 2, ok: 1, failed: 1, blocked: 3, costMicroUsd: 10_000 });
    expect(r.blockedByReason).toEqual([{ key: "mode", calls: 2, costMicroUsd: 0 }, { key: "budget_exceeded", calls: 1, costMicroUsd: 0 }]);
    // A blocked request isn't a call made: it never shows up per task.
    expect(r.byTask).toEqual([{ key: "idea.fill", calls: 2, costMicroUsd: 10_000 }]);
  });

  it("splits per project, person in project, task, model, initiator and account, most expensive first", () => {
    const r = buildUsageReport([
      row({ costMicroUsd: 5_000 }),
      row({ userId: "u2", costMicroUsd: 20_000, task: "coach.turn" }),
      row({ projectId: "p2", costMicroUsd: 1_000, model: "claude-haiku-5-5", initiator: "BACKGROUND", userId: null }),
      row({ projectId: null, chargedTo: "site", task: "dream.reply", costMicroUsd: 3_000 }),
    ]);
    expect(r.byProject.map((g) => [g.key, g.costMicroUsd])).toEqual([["p1", 25_000], ["–", 3_000], ["p2", 1_000]]);
    expect(r.byPersonInProject).toEqual([
      { projectId: "p1", userId: "u2", calls: 1, costMicroUsd: 20_000 },
      { projectId: "p1", userId: "u1", calls: 1, costMicroUsd: 5_000 },
    ]);
    expect(r.byTask[0]).toEqual({ key: "coach.turn", calls: 1, costMicroUsd: 20_000 });
    expect(r.byModel.map((g) => g.key)).toEqual(["claude-sonnet-5-5", "claude-haiku-5-5"]);
    expect(r.byInitiator.map((g) => g.key)).toEqual(["USER", "BACKGROUND"]);
    expect(r.byChargedTo.map((g) => [g.key, g.costMicroUsd])).toEqual([["project", 26_000], ["site", 3_000]]);
  });

  it("flags people and projects above three times the median", () => {
    const rows = ["a", "b", "c", "d"].map((u) => row({ userId: u, projectId: `p-${u}`, costMicroUsd: 1_000 }));
    rows.push(row({ userId: "e", projectId: "p-e", costMicroUsd: 3_001 }));
    rows.push(row({ userId: "big", projectId: "p-big", costMicroUsd: 10_000 }));
    const r = buildUsageReport(rows);
    // Median of 1000,1000,1000,1000,3001,10000 = 1000 → over 3000 stands out.
    expect(r.outlierPeople.map((o) => [o.key, o.timesMedian])).toEqual([["big", 10], ["e", 3]]);
    expect(r.outlierProjects.map((o) => o.key)).toEqual(["p-big", "p-e"]);
  });
});

describe("outliers and median", () => {
  it("says nothing about fewer than three spenders", () => {
    expect(outliers([{ key: "a", calls: 1, costMicroUsd: 1 }, { key: "b", calls: 1, costMicroUsd: 100 }])).toEqual([]);
  });
  it("ignores calls with nobody behind them", () => {
    expect(outliers([{ key: "–", calls: 1, costMicroUsd: 1_000_000 }, ...["a", "b", "c"].map((key) => ({ key, calls: 1, costMicroUsd: 10 }))])).toEqual([]);
  });
  it("takes the middle, or the mean of the two middle values", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});

describe("months and credits", () => {
  const now = new Date(Date.UTC(2026, 11, 6, 22));
  it("parses a month or falls back to the current one", () => {
    expect(parseMonth("2026-11", now)).toEqual({ key: "2026-11", from: new Date(Date.UTC(2026, 10, 1)), to: new Date(Date.UTC(2026, 11, 1)) });
    expect(parseMonth(undefined, now).key).toBe("2026-12");
    expect(parseMonth("2026-13", now).key).toBe("2026-12");
    expect(parseMonth("nonsense", now).key).toBe("2026-12");
  });
  it("steps between months across a year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("shows credits, with a decimal for small amounts", () => {
    expect(formatCredits(12_010)).toBe("1,2");
    expect(formatCredits(2_500_000)).toBe("250");
    expect(formatCredits(0)).toBe("0");
  });
});
