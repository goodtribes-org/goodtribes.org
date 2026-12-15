// The site's monthly AI cap (#370): $140 for all AI together, paused at 95 %.
const store = new Map<string, number>();
const ttls = new Map<string, number>();
let redisDown = false;
let logSum: number | null = 0; // what the AiCall log says the month cost; null = Postgres down
const aggregate = jest.fn(async () => {
  if (logSum === null) throw new Error("db down");
  return { _sum: { costMicroUsd: logSum } };
});

jest.mock("../lib/prisma", () => ({ prisma: { aiCall: { aggregate: (...a: unknown[]) => aggregate(...(a as [])) } } }));

jest.mock("../lib/redis", () => ({
  redisPub: {
    get: async (k: string) => {
      if (redisDown) throw new Error("down");
      return store.has(k) ? String(store.get(k)) : null;
    },
    incrby: async (k: string, n: number) => {
      if (redisDown) throw new Error("down");
      store.set(k, (store.get(k) ?? 0) + n);
      return store.get(k);
    },
    set: async (k: string, v: string, _ex: string, s: number) => {
      if (redisDown) throw new Error("down");
      store.set(k, Number(v));
      ttls.set(k, s);
      return "OK";
    },
    expire: async (k: string, s: number) => {
      ttls.set(k, s);
      return 1;
    },
    exists: async () => 0,
    incr: async () => 1,
  },
}));

import { getAiSiteStatus, isAiSitePaused, isAiTemporarilyUnavailable, recordAiSiteSpend } from "../lib/anthropic";

describe("the site's AI cap", () => {
  beforeEach(() => {
    store.clear();
    ttls.clear();
    redisDown = false;
    logSum = 0;
    aggregate.mockClear();
    process.env.AI_SITE_MONTHLY_BUDGET_USD = "10";
  });
  afterAll(() => {
    delete process.env.AI_SITE_MONTHLY_BUDGET_USD;
  });

  it("pauses AI at 95 % of the month's budget, like an outage", async () => {
    await recordAiSiteSpend(9_499_999);
    await expect(isAiSitePaused()).resolves.toBe(false);
    await expect(isAiTemporarilyUnavailable()).resolves.toBe(false);
    await recordAiSiteSpend(1);
    await expect(isAiSitePaused()).resolves.toBe(true);
    await expect(isAiTemporarilyUnavailable()).resolves.toBe(true);
  });

  it("counts per calendar month and sets the expiry on the first charge only", async () => {
    await recordAiSiteSpend(10);
    const key = `ai:spend:site:${new Date().toISOString().slice(0, 7)}`;
    expect(store.get(key)).toBe(10);
    ttls.set(key, 123);
    await recordAiSiteSpend(10);
    expect(ttls.get(key)).toBe(123);
  });

  it("reports the used share in percent", async () => {
    await recordAiSiteSpend(3_800_000);
    await expect(getAiSiteStatus()).resolves.toMatchObject({ usedPct: 38, paused: false, pauseAtPct: 95, period: { kind: "calendar" } });
  });

  it("pauses at 95 % from the AiCall log even when Redis has no key (#501)", async () => {
    logSum = 9_500_000;
    await expect(isAiSitePaused()).resolves.toBe(true);
    await expect(isAiTemporarilyUnavailable()).resolves.toBe(true);
  });

  it("uses the AiCall log when Redis is down", async () => {
    redisDown = true;
    logSum = 9_600_000;
    await expect(isAiSitePaused()).resolves.toBe(true);
  });

  it("counts the higher of the log and the Redis counter", async () => {
    logSum = 1_000_000;
    await recordAiSiteSpend(9_500_000); // e.g. spend before the log began
    await expect(isAiSitePaused()).resolves.toBe(true);
  });

  it("caches the log's sum for a minute", async () => {
    logSum = 2_000_000;
    await getAiSiteStatus();
    await getAiSiteStatus();
    expect(aggregate).toHaveBeenCalledTimes(1);
    const key = `ai:spend:site-log:${new Date().toISOString().slice(0, 7)}`;
    expect(store.get(key)).toBe(2_000_000);
    expect(ttls.get(key)).toBe(60);
    // Only from the start of this month (UTC), and never Azure's calls (#732),
    // which are paid from Microsoft's credit, not the Claude money.
    const now = new Date();
    expect(aggregate.mock.calls[0]).toEqual([{ where: { createdAt: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) }, provider: { not: "azure" } }, _sum: { costMicroUsd: true } }]);
  });

  describe("per credit period (#738)", () => {
    afterEach(() => {
      delete process.env.ANTHROPIC_CREDIT_PERIOD_ANCHOR;
      jest.useRealTimers();
    });

    it("counts from the credit's arrival and lets go when the next one comes", async () => {
      process.env.ANTHROPIC_CREDIT_PERIOD_ANCHOR = "2026-12-14T20:04:00Z";
      jest.useFakeTimers({ now: new Date("2026-12-20T12:00:00Z"), advanceTimers: true });
      await recordAiSiteSpend(9_500_000);
      expect(store.get("ai:spend:site:2026-12-14")).toBe(9_500_000);
      await expect(isAiSitePaused()).resolves.toBe(true);
      expect(aggregate.mock.calls[0]).toEqual([{ where: { createdAt: { gte: new Date("2026-12-14T20:04:00Z") }, provider: { not: "azure" } }, _sum: { costMicroUsd: true } }]);
      await expect(getAiSiteStatus()).resolves.toMatchObject({ period: { kind: "credit", end: "2027-01-14T20:04:00.000Z" } });

      // A new calendar month changes nothing: still the same credit.
      jest.setSystemTime(new Date("2027-01-02T12:00:00Z"));
      store.delete("ai:spend:site-log:2026-12-14");
      await expect(isAiSitePaused()).resolves.toBe(true);

      // The next credit: a new period, nothing spent in it yet.
      jest.setSystemTime(new Date("2027-01-14T20:05:00Z"));
      logSum = 0;
      await expect(isAiSitePaused()).resolves.toBe(false);
      expect(aggregate.mock.calls.at(-1)).toEqual([{ where: { createdAt: { gte: new Date("2027-01-14T20:04:00Z") }, provider: { not: "azure" } }, _sum: { costMicroUsd: true } }]);
    });
  });

  it("falls back to the Redis counter when Postgres is down", async () => {
    logSum = null;
    await recordAiSiteSpend(9_500_000);
    await expect(isAiSitePaused()).resolves.toBe(true);
  });

  it("fails open only when both Redis and Postgres are down", async () => {
    redisDown = true;
    logSum = null;
    await expect(recordAiSiteSpend(50_000_000)).resolves.toBeUndefined();
    await expect(isAiSitePaused()).resolves.toBe(false);
  });
});
