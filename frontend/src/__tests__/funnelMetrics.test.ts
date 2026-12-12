jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/aiParticipant", () => ({ getAiParticipantUser: jest.fn() }));
jest.mock("../lib/projectVisibility", () => ({ PUBLIC_PROJECT_WHERE: {} }));

import { activeProjectsByWeek, cohortFunnel, DREAM_GATE_DAYS, dreamToReality, median, recentWeeks, weekStart } from "../lib/funnelMetrics";

const d = (s: string) => new Date(`${s}T12:00:00Z`);

describe("weekStart / recentWeeks", () => {
  it("starts weeks on Monday UTC", () => {
    expect(weekStart(d("2026-12-03")).toISOString()).toBe("2026-11-30T00:00:00.000Z"); // a Thursday
    expect(weekStart(d("2026-11-30")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(weekStart(d("2026-12-06")).toISOString()).toBe("2026-11-30T00:00:00.000Z"); // Sunday
  });
  it("ends with the current week", () => {
    const weeks = recentWeeks(d("2026-12-03"), 3);
    expect(weeks.map((w) => w.toISOString().slice(0, 10))).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
  });
});

describe("cohortFunnel", () => {
  const weeks = recentWeeks(d("2026-10-07"), 2); // 2026-09-28, 2026-10-05
  const users = [
    { id: "a", createdAt: d("2026-09-29") },
    { id: "b", createdAt: d("2026-09-30") },
    { id: "c", createdAt: d("2026-10-06") },
  ];
  const steps = { dreamed: new Set(["a", "b", "c"]), openedTask: new Set(["a", "c"]), helped: new Set(["a"]) };

  it("counts each step per signup week", () => {
    const rows = cohortFunnel(users, steps, [], weeks, d("2026-10-07"));
    expect(rows.map((r) => [r.accounts, r.dreamed, r.openedTask, r.helped])).toEqual([[2, 2, 1, 1], [1, 1, 1, 0]]);
  });

  it("leaves 'active after 30 days' open until it can be known", () => {
    expect(cohortFunnel(users, steps, [], weeks, d("2026-10-07")).map((r) => r.active30)).toEqual([null, null]);
  });

  it("counts activity between day 30 and 60 after signup", () => {
    const activity = [
      { userId: "a", projectId: "p", at: d("2026-11-05") }, // day 37
      { userId: "b", projectId: "p", at: d("2026-10-10") }, // day 10: too early
    ];
    const rows = cohortFunnel(users, steps, activity, weeks, d("2026-12-31"));
    expect(rows[0].active30).toBe(1);
  });
});

describe("activeProjectsByWeek", () => {
  const weeks = recentWeeks(d("2026-10-07"), 2);
  it("counts published projects with two or more people active that week", () => {
    const activity = [
      { userId: "a", projectId: "p1", at: d("2026-09-29") },
      { userId: "b", projectId: "p1", at: d("2026-10-01") },
      { userId: "a", projectId: "p2", at: d("2026-10-01") },
      { userId: "a", projectId: "p2", at: d("2026-10-02") }, // same person twice
      { userId: "a", projectId: "draft", at: d("2026-10-06") },
      { userId: "b", projectId: "draft", at: d("2026-10-06") },
      { userId: "a", projectId: "p1", at: d("2026-10-06") },
      { userId: "c", projectId: "p1", at: d("2026-10-07") },
    ];
    expect(activeProjectsByWeek(activity, new Set(["p1", "p2"]), weeks)).toEqual([1, 1]);
  });
});

describe("dreamToReality (beslut 6, #659)", () => {
  const now = d("2026-12-12");
  const projects = [
    { id: "old-fast", createdAt: d("2026-09-01") }, // continue after 10 days
    { id: "old-slow", createdAt: d("2026-09-01") }, // continue after 91 days
    { id: "old-none", createdAt: d("2026-09-01") }, // never
    { id: "young", createdAt: d("2026-12-01") }, // continue after 4 days, too young for the share
  ];
  const gates = [
    { projectId: "old-fast", at: d("2026-09-11") },
    { projectId: "old-fast", at: d("2026-11-01") }, // a later one doesn't count
    { projectId: "old-slow", at: d("2026-12-01") },
    { projectId: "young", at: d("2026-12-05") },
    { projectId: "unknown", at: d("2026-12-05") }, // removed or an agent's project
  ];
  const reports = [{ projectId: "old-fast", at: d("2026-11-30") }];

  it("measures days to the first continue out of Dröm, and the share within 60 days of old enough projects", () => {
    const r = dreamToReality(projects, gates, reports, now);
    expect(r.projects).toBe(4);
    expect(r.gate.reached).toBe(3);
    expect(r.gate.medianDays).toBe(10); // 4, 10, 91
    expect(r.gate.knowable).toBe(3);
    expect(r.gate.withinDays).toBe(1);
    expect(DREAM_GATE_DAYS).toBe(60);
  });

  it("measures days to the first verified delivered impact", () => {
    const r = dreamToReality(projects, gates, reports, now);
    expect(r.impact).toEqual({ reached: 1, medianDays: 90 });
  });

  it("has no median without data", () => {
    expect(dreamToReality(projects, [], [], now).gate.medianDays).toBeNull();
    expect(median([2, 4])).toBe(3);
  });
});
