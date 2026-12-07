// Real-Postgres coverage for the coach's daily limit (AI-motorns plan steg 6,
// #514): what one person's coach turns charged to the introduction pool
// today, Swedish time, read from the AiCall log. Yesterday's turns, other
// tasks, other accounts and failed calls don't count.
import { prisma } from "@/lib/prisma";
import { spentSinceMicro } from "@/lib/aiCallLog";
import { stockholmDayStart } from "@/lib/coachCharge";

const s = `${process.pid}-coach-daily`;

describe("the coach's daily limit (integration)", () => {
  it("counts today's coach turns on the introduction pool only", async () => {
    const user = await prisma.user.create({ data: { email: `u-${s}@test.goodtribes.org`, name: "U" } });
    const other = await prisma.user.create({ data: { email: `o-${s}@test.goodtribes.org`, name: "O" } });
    const now = new Date();
    const today = stockholmDayStart(now);
    const yesterday = new Date(today.getTime() - 60_000);
    const row = (over: Record<string, unknown>) => ({
      userId: user.id, task: "coach.turn", feature: "coach", initiator: "USER" as const, provider: "anthropic",
      outcome: "OK" as const, chargedTo: "intro-pool", costMicroUsd: 1000, createdAt: now, ...over,
    });
    try {
      await prisma.aiCall.createMany({
        data: [
          row({}),
          row({ costMicroUsd: 2500 }),
          row({ createdAt: yesterday, costMicroUsd: 99_000 }),
          row({ chargedTo: "project", costMicroUsd: 50_000 }),
          row({ task: "dream.reply", feature: "dream-conversation", costMicroUsd: 40_000 }),
          row({ outcome: "FAILED", costMicroUsd: 0 }),
          row({ userId: other.id, costMicroUsd: 70_000 }),
        ],
      });
      expect(await spentSinceMicro(user.id, "coach.turn", "intro-pool", today)).toBe(3500);
      expect(await spentSinceMicro(user.id, "coach.turn", "intro-pool", new Date(today.getTime() - 86_400_000))).toBe(102_500);
    } finally {
      await prisma.aiCall.deleteMany({ where: { userId: { in: [user.id, other.id] } } });
      await prisma.user.deleteMany({ where: { id: { in: [user.id, other.id] } } });
    }
  });
});
