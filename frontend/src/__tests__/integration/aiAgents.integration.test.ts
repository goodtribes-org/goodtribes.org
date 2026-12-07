// Steg 14 (#526): AI work earns Tribe Tokens for the stewardship account
// "Stiftelsen GoodTribes", and neither it nor the agents count when votes,
// objections, profit shares or fork credits are weighed.
import { prisma } from "@/lib/prisma";
import { awardTokens, votingHolders } from "@/lib/tokens";
import { tokenHoldings, objectionStatus } from "@/lib/decisions";
import { AGENT_ROLE_KEYS, getAgentUser, getStewardUser, agentUserIds } from "@/lib/aiAgents";
import { seedUserAndProject, withRollback } from "./testDb";

describe("agents and the stewardship account (integration)", () => {
  it("an award to an agent lands with the stewardship account, and the journal follows it", async () => {
    await withRollback(async (tx) => {
      const { project } = await seedUserAndProject(tx);
      const agent = await getAgentUser("strategist");
      const steward = await getStewardUser();

      const row = await awardTokens(tx, { userId: agent.id, projectSlug: project.slug, tokens: 20, reason: "AI-arbete" });

      expect(row.userId).toBe(steward.id);
      expect(await tx.tokenLedger.count({ where: { userId: agent.id } })).toBe(0);
      const userLegs = await tx.ledgerJournalEntry.findMany({ where: { transactionId: row.id, account: "USER" } });
      expect(userLegs.length).toBeGreaterThan(0);
      expect(userLegs.every((l) => l.userId === steward.id)).toBe(true);
    });
  });

  it("an award to a person is untouched", async () => {
    await withRollback(async (tx) => {
      const { owner, project } = await seedUserAndProject(tx);
      const row = await awardTokens(tx, { userId: owner.id, projectSlug: project.slug, tokens: 5, reason: "Kort" });
      expect(row.userId).toBe(owner.id);
    });
  });

  it("every role has its own account, and all of them are known agents", async () => {
    const users = await Promise.all(AGENT_ROLE_KEYS.map((r) => getAgentUser(r)));
    const steward = await getStewardUser();
    expect(new Set(users.map((u) => u.id)).size).toBe(AGENT_ROLE_KEYS.length);
    const ids = await agentUserIds();
    for (const u of [...users, steward]) expect(ids.has(u.id)).toBe(true);
  });

  describe("weighing tokens", () => {
    const suffix = `${process.pid}-agents`;
    let slug = "";
    let personId = "";
    let projectId = "";

    beforeAll(async () => {
      const person = await prisma.user.create({ data: { email: `person-${suffix}@test.goodtribes.org`, name: "Person" } });
      personId = person.id;
      const project = await prisma.project.create({ data: { slug: `agents-${suffix}`, title: "Agents", ownerId: person.id, tags: [], sdgGoals: [] } });
      slug = project.slug;
      projectId = project.id;
      const steward = await getStewardUser();
      // The stewardship account holds far more than the person: if it counted,
      // the person alone could never reach a third.
      await prisma.tokenLedger.createMany({
        data: [
          { userId: person.id, projectSlug: slug, tokens: 10, reason: "Kort" },
          { userId: steward.id, projectSlug: slug, tokens: 90, reason: "AI-arbete" },
        ],
      });
    });

    afterAll(async () => {
      await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
      await prisma.project.delete({ where: { id: projectId } }).catch(() => {});
      await prisma.user.delete({ where: { id: personId } }).catch(() => {});
    });

    it("votingHolders leaves out the stewardship account", async () => {
      expect(await votingHolders(slug)).toEqual([{ userId: personId, balance: 10 }]);
    });

    it("an objection is weighed without the stewardship account's tokens", async () => {
      const status = objectionStatus([personId], await tokenHoldings(slug));
      expect(status).toMatchObject({ total: 10, objectionTokens: 10, reached: true });
    });
  });
});
