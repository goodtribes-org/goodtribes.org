import { coachChargeTarget, coachDailyLimitMicroUsd, stockholmDayStart } from "../lib/coachCharge";

const project = (phase: "IDEA" | "SPRINT" | "PILOT" | "PRODUCTION") => ({ id: "p1", phase });

describe("coachChargeTarget (steg 6, #514)", () => {
  it("a member in the Idé phase: the introduction pool while it has money", () => {
    expect(coachChargeTarget({ pageProject: project("IDEA"), isMember: true, introPoolHasCredits: true })).toEqual({ target: { account: "INTRO_POOL" }, projectId: "p1", dailyLimit: false });
    // SPRINT is shown as Idé.
    expect(coachChargeTarget({ pageProject: project("SPRINT"), isMember: true, introPoolHasCredits: true }).target).toEqual({ account: "INTRO_POOL" });
  });

  it("a member in the Idé phase with an empty pool: the project", () => {
    expect(coachChargeTarget({ pageProject: project("IDEA"), isMember: true, introPoolHasCredits: false })).toEqual({ target: { account: "PROJECT", projectId: "p1" }, projectId: "p1", dailyLimit: false });
  });

  it("a member after the Idé phase: the project", () => {
    expect(coachChargeTarget({ pageProject: project("PILOT"), isMember: true, introPoolHasCredits: true })).toEqual({ target: { account: "PROJECT", projectId: "p1" }, projectId: "p1", dailyLimit: false });
  });

  it("someone else's project: the introduction pool with a daily limit, and that project's settings don't apply", () => {
    expect(coachChargeTarget({ pageProject: project("PRODUCTION"), isMember: false, introPoolHasCredits: true })).toEqual({ target: { account: "INTRO_POOL" }, projectId: null, dailyLimit: true });
  });

  it("no project page: the introduction pool with a daily limit", () => {
    expect(coachChargeTarget({ pageProject: null, isMember: false, introPoolHasCredits: false })).toEqual({ target: { account: "INTRO_POOL" }, projectId: null, dailyLimit: true });
  });
});

describe("the daily limit", () => {
  const env = process.env.AI_COACH_DAILY_CREDITS;
  afterEach(() => { process.env.AI_COACH_DAILY_CREDITS = env; });

  it("is 20 credits unless set", () => {
    delete process.env.AI_COACH_DAILY_CREDITS;
    expect(coachDailyLimitMicroUsd()).toBe(200_000);
    process.env.AI_COACH_DAILY_CREDITS = "50";
    expect(coachDailyLimitMicroUsd()).toBe(500_000);
    process.env.AI_COACH_DAILY_CREDITS = "nonsense";
    expect(coachDailyLimitMicroUsd()).toBe(200_000);
  });

  it("starts over at midnight Swedish time, winter and summer", () => {
    // 00:30 in Stockholm on 7 Dec = 23:30 UTC on 6 Dec.
    expect(stockholmDayStart(new Date("2026-12-06T23:30:00Z")).toISOString()).toBe("2026-12-06T23:00:00.000Z");
    expect(stockholmDayStart(new Date("2026-12-07T22:59:00Z")).toISOString()).toBe("2026-12-06T23:00:00.000Z");
    expect(stockholmDayStart(new Date("2026-07-01T12:00:00Z")).toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
});
