// Real-Postgres coverage for the credit ledger's accounts (AI-motorns plan
// steg 5, #511): a call without a project is charged to the introduction pool,
// GoodTribes' own work to the platform pool, a project draws its Idé pot
// before a granted application, an empty pool refuses and a top-up reopens
// it, and the database itself keeps pool rows and project rows apart.
import type AnthropicSdk from "@anthropic-ai/sdk";
import { prisma } from "@/lib/prisma";
import { withSpendMetering } from "@/lib/aiMode";
import { chargeTarget } from "@/lib/aiCharge";
import {
  decideAiCreditRequest,
  getAiCreditSources,
  getAiCreditStatus,
  getAiPoolStatus,
  hasCreditsFor,
  poolMonthlyCredits,
  recordAiCreditSpend,
  recordCreditSpend,
  requestAiCredits,
  topUpAiPool,
} from "@/lib/aiCredits";

const s = `${process.pid}-ai-credit-accounts`;

async function eventually<T>(read: () => Promise<T | null | undefined>, timeoutMs = 5000): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const v = await read();
    if (v) return v;
    if (Date.now() > until) throw new Error("timed out waiting for the row");
    await new Promise((r) => setTimeout(r, 50));
  }
}

function fakeClient(create: jest.Mock): AnthropicSdk {
  return { messages: { create } } as unknown as AnthropicSdk;
}

// The pools are shared by the whole database: only this file touches them.
const clearPools = () => prisma.aiCreditEntry.deleteMany({ where: { account: { in: ["INTRO_POOL", "PLATFORM_POOL"] } } });

describe("AI credit accounts (integration)", () => {
  beforeEach(clearPools);
  afterAll(clearPools);

  it("charges a dream reply without a project to the introduction pool, and funding calls to the platform pool", async () => {
    const user = await prisma.user.create({ data: { email: `u-${s}@test.goodtribes.org`, name: "U" } });
    try {
      const create = jest.fn().mockResolvedValue({ content: [], usage: { input_tokens: 1000, output_tokens: 200 } });
      const dream = withSpendMetering(fakeClient(create), { projectId: null, feature: "dream-conversation", task: "dream.reply", initiator: "USER", userId: user.id, chargeTarget: chargeTarget("dream.reply", null) });
      await dream.messages.create({ model: "claude-haiku-4-5", max_tokens: 10, messages: [] });
      const spend = await eventually(() => prisma.aiCreditEntry.findFirst({ where: { account: "INTRO_POOL", kind: "SPEND" } }));
      expect(spend).toMatchObject({ projectId: null, amountMicroUsd: -2000, feature: "dream-conversation" });
      expect(spend.sourceRef).toMatch(/^intro-pool:\d{4}-\d{2}$/);
      expect(await prisma.aiCall.findUniqueOrThrow({ where: { id: spend.aiCallId! } })).toMatchObject({ task: "dream.reply", chargedTo: "intro-pool" });

      const funding = withSpendMetering(fakeClient(create), { projectId: null, feature: "funding-calls", task: "funding-call.suggest-fields", initiator: "USER", userId: user.id, chargeTarget: chargeTarget("funding-call.suggest-fields", null) });
      await funding.messages.create({ model: "claude-haiku-4-5", max_tokens: 10, messages: [] });
      const platform = await eventually(() => prisma.aiCreditEntry.findFirst({ where: { account: "PLATFORM_POOL", kind: "SPEND" } }));
      expect(platform.sourceRef).toMatch(/^platform-pool:/);

      expect(await getAiPoolStatus("INTRO_POOL")).toMatchObject({ monthly: poolMonthlyCredits("INTRO_POOL"), toppedUp: 0, used: 1 });
      expect(await getAiPoolStatus("PLATFORM_POOL")).toMatchObject({ monthly: poolMonthlyCredits("PLATFORM_POOL") });
    } finally {
      await prisma.aiCall.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("an empty pool refuses, and a site admin's top-up reopens it for the month", async () => {
    const admin = await prisma.user.create({ data: { email: `a-${s}@test.goodtribes.org`, name: "A" } });
    try {
      const pool = { account: "INTRO_POOL" as const };
      expect(await hasCreditsFor(pool)).toBe(true);
      await recordCreditSpend(pool, poolMonthlyCredits("INTRO_POOL") * 10_000, "dream-conversation");
      expect(await hasCreditsFor(pool)).toBe(false);
      expect(await getAiPoolStatus("INTRO_POOL")).toMatchObject({ left: 0, usedPct: 100 });

      expect(await topUpAiPool("INTRO_POOL", 0, admin.id)).toEqual({ ok: false, error: "invalid_amount" });
      expect(await topUpAiPool("INTRO_POOL", 300, admin.id)).toEqual({ ok: true });
      expect(await hasCreditsFor(pool)).toBe(true);
      expect(await getAiPoolStatus("INTRO_POOL")).toMatchObject({ toppedUp: 300, left: 300 });
      // The other pool is untouched.
      expect(await hasCreditsFor({ account: "PLATFORM_POOL" })).toBe(true);
    } finally {
      await prisma.user.delete({ where: { id: admin.id } });
    }
  });

  it("a pool's budget is per month: last month's rows don't count", async () => {
    const pool = { account: "PLATFORM_POOL" as const };
    const lastMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 15));
    await prisma.aiCreditEntry.create({ data: { account: "PLATFORM_POOL", kind: "SPEND", amountMicroUsd: -50_000_000, createdAt: lastMonth } });
    expect(await hasCreditsFor(pool)).toBe(true);
    expect((await getAiPoolStatus("PLATFORM_POOL")).used).toBe(0);
  });

  it("a project draws its Idé pot before a granted application, and its balance is unchanged by the pools", async () => {
    const lead = await prisma.user.create({ data: { email: `lead-${s}@test.goodtribes.org`, name: "Lead" } });
    const admin = await prisma.user.create({ data: { email: `adm-${s}@test.goodtribes.org`, name: "Admin" } });
    const project = await prisma.project.create({ data: { slug: `accounts-${s}`, title: "Konton", ownerId: lead.id, tags: [], sdgGoals: [] } });
    try {
      const req = await requestAiCredits(project.id, lead.id, 100, "Mer till intervjuerna, tack.");
      if (!req.ok) throw new Error("request failed");
      await decideAiCreditRequest(req.id, admin.id, { approve: true, credits: 100 });

      await recordAiCreditSpend(project.id, 1_500_000, "critique"); // 150 of the pot's 200
      await recordAiCreditSpend(project.id, 1_000_000, "critique"); // the pot's last 50, as the source is picked before the spend
      await recordAiCreditSpend(project.id, 300_000, "critique"); // now from the application
      const spends = await prisma.aiCreditEntry.findMany({ where: { projectId: project.id, kind: "SPEND" }, orderBy: { createdAt: "asc" } });
      expect(spends.map((r) => [r.account, r.sourceRef])).toEqual([
        ["PROJECT", "idea-pot"],
        ["PROJECT", "idea-pot"],
        ["PROJECT", `request:${req.id}`],
      ]);
      expect(await getAiCreditSources(project.id)).toEqual([
        { ref: "idea-pot", grantedMicro: 2_000_000, leftMicro: -500_000 },
        { ref: `request:${req.id}`, grantedMicro: 1_000_000, leftMicro: 700_000 },
      ]);
      // 300 given, 280 used.
      expect(await getAiCreditStatus(project.id)).toMatchObject({ total: 300, left: 20 });
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.deleteMany({ where: { id: { in: [lead.id, admin.id] } } });
    }
  });

  it("the database keeps project rows and pool rows apart", async () => {
    // The CHECK is in the migration; a database made with `prisma db push`
    // (CI's fallback, see README) doesn't have it, and then there's nothing to test.
    const [{ n }] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM pg_constraint WHERE conname = 'AiCreditEntry_account_project_check'`;
    if (Number(n) === 0) return;
    const lead = await prisma.user.create({ data: { email: `chk-${s}@test.goodtribes.org`, name: "C" } });
    const project = await prisma.project.create({ data: { slug: `check-${s}`, title: "Check", ownerId: lead.id, tags: [], sdgGoals: [] } });
    try {
      await expect(prisma.aiCreditEntry.create({ data: { account: "PROJECT", kind: "SPEND", amountMicroUsd: -1 } })).rejects.toThrow();
      await expect(prisma.aiCreditEntry.create({ data: { account: "INTRO_POOL", projectId: project.id, kind: "SPEND", amountMicroUsd: -1 } })).rejects.toThrow();
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.delete({ where: { id: lead.id } });
    }
  });
});
