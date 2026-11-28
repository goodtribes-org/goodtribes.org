// The site's monthly AI cap (#370): $140 for all AI together, paused at 95 %.
const store = new Map<string, number>();
const ttls = new Map<string, number>();
let redisDown = false;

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
    await expect(getAiSiteStatus()).resolves.toEqual({ usedPct: 38, paused: false, pauseAtPct: 95 });
  });

  it("fails open when Redis is down", async () => {
    redisDown = true;
    await expect(recordAiSiteSpend(50_000_000)).resolves.toBeUndefined();
    await expect(isAiSitePaused()).resolves.toBe(false);
  });
});
