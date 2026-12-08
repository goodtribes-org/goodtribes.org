// Fasbonus (#535): a CONTINUE starts a waiting bonus, a week later it is
// paid through awardTokens (once, even if settled twice), 20 % with a
// verified DELIVERED impact report, and a "no" vote cancels it.
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));

import { getPhaseBonusView, settleDuePhaseBonuses, settlePhaseBonuses, startPhaseBonus } from "@/lib/phaseBonus";
import { getAgentUser, getStewardUser } from "@/lib/aiAgents";

const s = `${process.pid}-phasebonus`;
const DAY = 24 * 60 * 60 * 1000;

describe("phase bonus (integration)", () => {
  let annaId = "";
  let saraId = "";
  let projectId = "";
  let slug = "";
  const created: string[] = [];

  beforeAll(async () => {
    const anna = await prisma.user.create({ data: { email: `anna-${s}@test.goodtribes.org`, name: "Anna" } });
    const sara = await prisma.user.create({ data: { email: `sara-${s}@test.goodtribes.org`, name: "Sara" } });
    annaId = anna.id;
    saraId = sara.id;
    created.push(annaId, saraId);
    const project = await prisma.project.create({ data: { slug: `phasebonus-${s}`, title: "Läxhjälp", ownerId: annaId, tags: [], sdgGoals: [], createdAt: new Date(Date.now() - 60 * DAY) } });
    projectId = project.id;
    slug = project.slug;
    await prisma.projectMember.createMany({ data: [{ projectId, userId: annaId, role: "FOUNDER" }, { projectId, userId: saraId, role: "MEMBER" }] });
  });

  afterAll(async () => {
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
    await prisma.notification.deleteMany({ where: { userId: { in: created } } });
    await prisma.poll.deleteMany({ where: { projectSlug: slug } });
    await prisma.project.delete({ where: { id: projectId } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: created } } });
  });

  // A done card in the phase that paid `tokens` for the work to `userId`.
  async function doneCard(phase: "IDEA" | "PILOT", assigneeId: string, payTo: string, tokens: number) {
    const card = await prisma.kanbanCard.create({ data: { projectSlug: slug, title: `Kort ${tokens}`, column: "DONE", order: 0, createdById: annaId, assigneeId, phase } });
    await prisma.tokenLedger.create({ data: { userId: payTo, projectSlug: slug, kanbanCardId: card.id, tokens, reason: `Uppgift klar: ${card.title}` } });
    await prisma.tokenLedger.create({ data: { userId: annaId, projectSlug: slug, kanbanCardId: card.id, tokens: 5, reason: `Kortskapare-bonus: ${card.title}` } });
  }

  async function gate(fromPhase: "IDEA" | "PILOT", at: Date) {
    return prisma.$transaction(async (tx) => {
      const g = await tx.phaseGateDecision.create({ data: { projectId, fromPhase, outcome: "CONTINUE", decidedById: annaId, createdAt: at } });
      await startPhaseBonus(tx, { projectId, gateDecisionId: g.id, phase: fromPhase, decidedAt: g.createdAt });
      return g;
    });
  }

  const bonusTokens = (userId: string) =>
    prisma.tokenLedger.aggregate({ where: { projectSlug: slug, userId, reason: { startsWith: "Fasbonus" } }, _sum: { tokens: true } }).then((r) => r._sum.tokens ?? 0);

  it("pays 10 % a week after the gate, once, and the agents' part to the steward", async () => {
    const agent = await getAgentUser("idea-developer");
    const steward = await getStewardUser();
    await doneCard("IDEA", annaId, annaId, 120);
    await doneCard("IDEA", saraId, saraId, 30);
    await doneCard("IDEA", agent.id, steward.id, 40);
    const stewardBefore = await bonusTokens(steward.id);

    const g = await gate("IDEA", new Date(Date.now() - 3 * DAY));
    await settlePhaseBonuses(projectId);
    expect(await bonusTokens(annaId)).toBe(0);
    const waiting = await getPhaseBonusView(g.id);
    expect(waiting).toMatchObject({ status: "PENDING", ratePercent: 10 });
    expect(waiting!.lines.map((l) => [l.name, l.bonus, l.agent])).toEqual([["Anna", 12, false], ["Sara", 3, false], [agent.name, 4, true]]);

    // The sweep doesn't pay before the week is up either.
    await settleDuePhaseBonuses();
    expect(await bonusTokens(annaId)).toBe(0);

    // The cron sweep and a page view at the same time still pay once.
    const later = new Date(Date.now() + 5 * DAY);
    await Promise.all([settleDuePhaseBonuses(later), settlePhaseBonuses(projectId, later)]);
    expect(await bonusTokens(annaId)).toBe(12);
    expect(await bonusTokens(saraId)).toBe(3);
    expect((await bonusTokens(steward.id)) - stewardBefore).toBe(4);
    const paid = await getPhaseBonusView(g.id);
    expect(paid).toMatchObject({ status: "PAID", ratePercent: 10 });
    expect(paid!.lines.find((l) => l.earnerId === agent.id)).toMatchObject({ bonus: 4, earned: 40, agent: true });

    // Back to Idé and forward again: no second bonus for the same phase.
    const again = await gate("IDEA", new Date());
    expect(await prisma.phaseBonus.findUnique({ where: { gateDecisionId: again.id } })).toBeNull();
  });

  it("pays 20 % when a DELIVERED report from the phase is verified, and a 'no' vote cancels", async () => {
    await doneCard("PILOT", saraId, saraId, 50);
    const start = new Date(Date.now() - 2 * DAY);
    await prisma.impactReport.create({ data: { projectId, sdgGoals: [4], metricDescription: "Elever", metricValue: 12, kind: "DELIVERED", createdAt: start, verifiedAt: new Date() } });
    // A grant is support in, not impact out: it doesn't count.
    await prisma.impactReport.create({ data: { projectId, sdgGoals: [4], metricDescription: "Bidrag", metricValue: 1, kind: "SUPPORT_RECEIVED", createdAt: start, verifiedAt: new Date() } });
    const g = await gate("PILOT", new Date(Date.now() - DAY));
    expect((await getPhaseBonusView(g.id))!.ratePercent).toBe(20);

    const poll = await prisma.poll.create({
      data: { projectSlug: slug, createdById: saraId, title: "Var fasen klar?", type: "yes_no", isBinding: true, status: "closed", options: { create: [{ label: "Ja", sortOrder: 0 }, { label: "Nej", sortOrder: 1 }] } },
      include: { options: true },
    });
    await prisma.pollVote.create({ data: { pollId: poll.id, pollOptionId: poll.options.find((o) => o.sortOrder === 1)!.id, userId: saraId, tokenWeight: 80 } });
    await prisma.phaseGateDecision.update({ where: { id: g.id }, data: { pollId: poll.id } });

    const sara = await bonusTokens(saraId);
    await settlePhaseBonuses(projectId, new Date(Date.now() + 10 * DAY));
    expect(await bonusTokens(saraId)).toBe(sara);
    expect((await getPhaseBonusView(g.id))!.status).toBe("CANCELLED");
  });
});
