// Real-Postgres coverage for src/lib/tokens.ts. These functions are pure
// transactional SQL (no business logic a mocked PrismaClient couldn't fake
// convincingly) — what a unit test can't catch is exactly what's tested here:
// that an award writes its TokenLedger row and journal legs (and, since #527,
// no GT), that unique/foreign-key constraints are satisfied, and that
// reverseCardTokens still removes the GT mirror of an award from before #527
// (GtLedger-before-TokenLedger, see tokens.ts's comment).
import { awardTokens, mintCardCompletion, reverseCardTokens } from "@/lib/tokens";
import { seedUser, seedUserAndProject, withRollback } from "./testDb";

describe("tokens.ts (integration)", () => {
  it("awardTokens mints a TokenLedger row and balanced journal legs, and no GT (#527)", async () => {
    await withRollback(async (tx) => {
      const { owner, project } = await seedUserAndProject(tx);

      const ledgerRow = await awardTokens(tx, {
        userId: owner.id,
        projectSlug: project.slug,
        tokens: 30,
        reason: "test award",
      });

      expect(ledgerRow.tokens).toBe(30);

      expect(await tx.gtLedger.count({ where: { userId: owner.id } })).toBe(0);

      const legs = await tx.ledgerJournalEntry.findMany({ where: { transactionId: ledgerRow.id } });
      expect(legs.map((l) => l.currency)).toEqual(["TRIBE_TOKEN", "TRIBE_TOKEN"]);
      expect(legs.reduce((n, l) => n + l.amount, 0)).toBe(0);
    });
  });

  it("mintCardCompletion pays subtask completers plus the fixed creator/approver bonuses, all tied to the card", async () => {
    await withRollback(async (tx) => {
      const { owner: creator, project } = await seedUserAndProject(tx);
      const completer = await seedUser(tx, "completer");
      const approver = await seedUser(tx, "approver");

      const card = await tx.kanbanCard.create({
        data: {
          projectSlug: project.slug,
          title: "Test card",
          priority: "high",
          createdById: creator.id,
        },
      });

      const payees = await mintCardCompletion(tx, {
        card: { id: card.id, projectSlug: project.slug, title: card.title, priority: card.priority, createdById: creator.id },
        tokenValue: 30,
        subtasks: [{ completedById: completer.id }],
        assigneeId: null,
        approverId: approver.id,
      });

      expect(payees).toEqual([{ userId: completer.id, tokens: 30 }]);

      const cardLedgerRows = await tx.tokenLedger.findMany({ where: { kanbanCardId: card.id }, orderBy: { tokens: "desc" } });
      expect(cardLedgerRows).toHaveLength(3); // completer payout + creator bonus + approver bonus
      const byUser = Object.fromEntries(cardLedgerRows.map((r) => [r.userId, r.tokens]));
      expect(byUser[completer.id]).toBe(30);
      expect(byUser[creator.id]).toBe(5);
      expect(byUser[approver.id]).toBe(5);

      // Since #527 a card payout mints no GT.
      const mirrors = await tx.gtLedger.findMany({ where: { sourceTokenLedgerId: { in: cardLedgerRows.map((r) => r.id) } } });
      expect(mirrors).toHaveLength(0);
    });
  });

  it("reverseCardTokens deletes a card's tokens (and any GT) and returns the distinct affected user ids", async () => {
    await withRollback(async (tx) => {
      const { owner: creator, project } = await seedUserAndProject(tx);
      const completer = await seedUser(tx, "completer");
      const approver = await seedUser(tx, "approver");

      const card = await tx.kanbanCard.create({
        data: { projectSlug: project.slug, title: "Reversible card", priority: "normal", createdById: creator.id },
      });

      await mintCardCompletion(tx, {
        card: { id: card.id, projectSlug: project.slug, title: card.title, priority: card.priority, createdById: creator.id },
        tokenValue: 20,
        subtasks: [{ completedById: completer.id }],
        assigneeId: null,
        approverId: approver.id,
      });

      const affectedUsers = await reverseCardTokens(tx, card.id);
      expect(new Set(affectedUsers)).toEqual(new Set([completer.id, creator.id, approver.id]));

      const remainingTokenLedger = await tx.tokenLedger.findMany({ where: { kanbanCardId: card.id } });
      expect(remainingTokenLedger).toHaveLength(0);

      // GtLedger mirrors must be gone too, not just orphaned with a null
      // sourceTokenLedgerId — this is the specific bug reverseCardTokens's
      // comment warns about (onDelete: SetNull would otherwise leave a GT
      // balance standing for a completion that no longer exists).
      const remainingMirrorsForUsers = await tx.gtLedger.findMany({
        where: { userId: { in: [completer.id, creator.id, approver.id] } },
      });
      expect(remainingMirrorsForUsers).toHaveLength(0);

      // Awards without a GT mirror (#527) still get their reversal legs.
      const legs = await tx.ledgerJournalEntry.findMany({ where: { projectSlug: project.slug, currency: "TRIBE_TOKEN" } });
      expect(legs.filter((l) => l.transactionId.startsWith("reverse:"))).toHaveLength(6);
      expect(legs.reduce((n, l) => n + l.amount, 0)).toBe(0);
    });
  });

  it("reverseCardTokens also removes the GT mirror of an award from before #527, and the journal still balances", async () => {
    await withRollback(async (tx) => {
      const { owner: creator, project } = await seedUserAndProject(tx);
      const completer = await seedUser(tx, "completer");
      const card = await tx.kanbanCard.create({
        data: { projectSlug: project.slug, title: "Old card", priority: "normal", createdById: creator.id },
      });
      // An award as awardTokens wrote it before #527: the Tribe Token row, its
      // 10% GT mirror, and four journal legs.
      const row = await tx.tokenLedger.create({ data: { userId: completer.id, projectSlug: project.slug, kanbanCardId: card.id, tokens: 20, reason: "old award" } });
      const gt = await tx.gtLedger.create({ data: { userId: completer.id, tokens: 2, sourceTokenLedgerId: row.id, reason: "GT-spegling: old award" } });
      await tx.ledgerJournalEntry.createMany({
        data: [
          { transactionId: row.id, currency: "TRIBE_TOKEN", account: "MINT", amount: -20, projectSlug: project.slug, tokenLedgerId: row.id, reason: "old award" },
          { transactionId: row.id, currency: "TRIBE_TOKEN", account: "USER", amount: 20, userId: completer.id, projectSlug: project.slug, tokenLedgerId: row.id, reason: "old award" },
          { transactionId: row.id, currency: "GT", account: "MINT", amount: -2, gtLedgerId: gt.id, reason: "GT-spegling: old award" },
          { transactionId: row.id, currency: "GT", account: "USER", amount: 2, userId: completer.id, gtLedgerId: gt.id, reason: "GT-spegling: old award" },
        ],
      });

      expect(await reverseCardTokens(tx, card.id)).toEqual([completer.id]);
      expect(await tx.gtLedger.count({ where: { userId: completer.id } })).toBe(0);
      const legs = await tx.ledgerJournalEntry.findMany({ where: { transactionId: { in: [row.id, `reverse:${row.id}`] } } });
      expect(legs).toHaveLength(8);
      for (const currency of ["TRIBE_TOKEN", "GT"]) {
        expect(legs.filter((l) => l.currency === currency).reduce((n, l) => n + l.amount, 0)).toBe(0);
      }
    });
  });

  it("reverseCardTokens on a card with no token history returns an empty array and touches nothing", async () => {
    await withRollback(async (tx) => {
      const { owner: creator, project } = await seedUserAndProject(tx);
      const card = await tx.kanbanCard.create({
        data: { projectSlug: project.slug, title: "Untouched card", priority: "low", createdById: creator.id },
      });

      const affectedUsers = await reverseCardTokens(tx, card.id);
      expect(affectedUsers).toEqual([]);
    });
  });
});
