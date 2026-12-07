// Real-Postgres coverage for the limits within an account (AI-motorns plan
// steg 8, #518): counted from AiCall and the credit ledger, this month only,
// one person's calls never counting against another's, and a grant during
// the month raising the shares.
import { prisma } from "@/lib/prisma";
import { hasCreditsFor, creditMonthStart } from "@/lib/aiCredits";
import { checkAiLimits, getPersonShareStatus } from "@/lib/aiLimits";

const s = `${process.pid}-ai-limits`;
const credits = (n: number) => n * 10_000;

describe("AI limits (integration)", () => {
  it("person share, solo exemption, background share and a mid-month grant", async () => {
    const lead = await prisma.user.create({ data: { email: `lead-${s}@test.goodtribes.org`, name: "Lead" } });
    const member = await prisma.user.create({ data: { email: `mem-${s}@test.goodtribes.org`, name: "Mem" } });
    const project = await prisma.project.create({ data: { slug: `limits-${s}`, title: "Gränser", ownerId: lead.id, tags: [], sdgGoals: [] } });
    const target = { account: "PROJECT" as const, projectId: project.id };
    const call = (userId: string | null, initiator: "USER" | "BACKGROUND", cost: number, createdAt = new Date()) => ({
      projectId: project.id, userId, task: "mindmap.generate", feature: "mindmap", initiator, provider: "anthropic", outcome: "OK" as const, chargedTo: "project", costMicroUsd: cost, createdAt,
    });
    try {
      await prisma.projectMember.create({ data: { projectId: project.id, userId: lead.id, role: "FOUNDER" } });
      await hasCreditsFor(target); // creates the Idé pot: the base is 200

      // Alone: no person share, however much is used.
      await prisma.aiCall.create({ data: call(lead.id, "USER", credits(150)) });
      expect(await checkAiLimits(target, "USER", lead.id)).toBeNull();
      expect(await getPersonShareStatus(project.id, lead.id)).toBeNull();

      // Two members: the lead is over 50 % of 200, the member isn't.
      await prisma.projectMember.create({ data: { projectId: project.id, userId: member.id, role: "MEMBER" } });
      expect(await checkAiLimits(target, "USER", lead.id)).toBe("person_share");
      expect(await checkAiLimits(target, "USER", member.id)).toBeNull();
      expect(await getPersonShareStatus(project.id, lead.id)).toEqual({ usedPct: 100, sharePct: 50 });

      // Last month's calls don't count.
      const lastMonth = new Date(creditMonthStart().getTime() - 86_400_000);
      await prisma.aiCall.create({ data: call(member.id, "USER", credits(500), lastMonth) });
      expect(await checkAiLimits(target, "USER", member.id)).toBeNull();

      // A grant during the month raises the base: 200 + 200 → the lead's share is 200.
      await prisma.aiCreditEntry.create({ data: { account: "PROJECT", projectId: project.id, kind: "GRANTED", sourceRef: "test", amountMicroUsd: credits(200) } });
      expect(await checkAiLimits(target, "USER", lead.id)).toBeNull();

      // The background: 40 % of 400 = 160. The lead's USER calls don't count.
      expect(await checkAiLimits(target, "BACKGROUND", null)).toBeNull();
      await prisma.aiCall.create({ data: call(null, "BACKGROUND", credits(160)) });
      expect(await checkAiLimits(target, "BACKGROUND", null)).toBe("background_share");
      expect(await checkAiLimits(target, "USER", member.id)).toBeNull();
    } finally {
      await prisma.aiCall.deleteMany({ where: { projectId: project.id } });
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.deleteMany({ where: { id: { in: [lead.id, member.id] } } });
    }
  });

  it("the introduction pool: 100 credits a month per person", async () => {
    const user = await prisma.user.create({ data: { email: `intro-${s}@test.goodtribes.org`, name: "I" } });
    const pool = { account: "INTRO_POOL" as const };
    const row = (cost: number) => ({ userId: user.id, task: "coach.turn", feature: "coach", initiator: "USER" as const, provider: "anthropic", outcome: "OK" as const, chargedTo: "intro-pool", costMicroUsd: cost });
    try {
      await prisma.aiCall.create({ data: row(credits(99)) });
      expect(await checkAiLimits(pool, "USER", user.id)).toBeNull();
      await prisma.aiCall.create({ data: { ...row(credits(1)), task: "dream.reply", feature: "dream-conversation" } });
      expect(await checkAiLimits(pool, "USER", user.id)).toBe("intro_person_month");
      expect(await checkAiLimits(pool, "USER", null)).toBeNull();
    } finally {
      await prisma.aiCall.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
