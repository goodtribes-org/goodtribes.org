import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { agentUserIds, getStewardUser, isAgentEmail, STEWARD } from "@/lib/aiAgents";
import { cardCompletionPayouts, computeCardPayees, CREATOR_BONUS_TOKENS, APPROVER_BONUS_TOKENS, type SubtaskForPayout } from "./payoutMath";

export { computeCardPayees, CREATOR_BONUS_TOKENS, APPROVER_BONUS_TOKENS, type SubtaskForPayout };

// A user's total GT balance across the whole platform — used to weight
// votes in platform-wide polls (Granskningsrådet elections, PRD 5.53).
// Since #527 (Niklas, 2026-12-07) a Tribe Token award no longer mints GT, so
// these are the balances from before that, minus what the shop spent; how GT
// is earned from now on is still to be decided.
export async function getGtBalance(userId: string): Promise<number> {
  const aggregate = await prisma.gtLedger.aggregate({
    where: { userId },
    _sum: { tokens: true },
  });
  return aggregate._sum.tokens ?? 0;
}

// A project's Tribe Token holders with a voice: everyone with a positive
// balance except the agents and the stewardship account (steg 14, #526), which
// have no vote and no profit share. Use this wherever tokens are weighed:
// objections, profit distribution, fork credits.
export async function votingHolders(projectSlug: string): Promise<{ userId: string; balance: number }[]> {
  const [rows, agents] = await Promise.all([
    prisma.tokenLedger.groupBy({ by: ["userId"], where: { projectSlug }, _sum: { tokens: true } }),
    agentUserIds(),
  ]);
  return rows
    .map((r) => ({ userId: r.userId, balance: r._sum.tokens ?? 0 }))
    .filter((h) => h.balance > 0 && !agents.has(h.userId));
}

// Single place that mints a project-scoped Tribe Token — every token award
// (card payouts, admin backfills, …) goes through this. It used to mint a 10%
// GT mirror too; that link was removed in #527 (Niklas, 2026-12-07: Tribe
// Tokens and GT are no longer connected).
//
// `idempotencyKey` is optional: pass a stable, caller-chosen key derived from
// the real-world event being paid out for (e.g. a Stripe session id) when
// that event could plausibly fire more than once (webhook redelivery, a
// double-submitted form, a retried job). If a TokenLedger row with that key
// already exists, it's returned as-is with no new award created
// — the mint chokepoint itself refuses the duplicate, instead of every caller
// having to invent its own protection. Omit it for awards with no natural
// replay risk (nothing changes from before). Two concurrent calls with the
// same new key race on the column's unique constraint; the loser gets a
// Prisma P2002 from this create and should treat that as "already awarded,
// no-op" (see the Stripe webhook's existing P2002-catch for the pattern).
export async function awardTokens(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    projectSlug: string;
    kanbanCardId?: string | null;
    tokens: number;
    reason: string;
    idempotencyKey?: string | null;
  }
) {
  if (params.idempotencyKey) {
    const existing = await tx.tokenLedger.findUnique({ where: { idempotencyKey: params.idempotencyKey } });
    if (existing) return existing;
  }

  // AI work earns tokens for the stewardship account, never for an agent
  // (steg 14, #526): every award, including card creator bonuses for cards
  // an agent made, lands with "Stiftelsen GoodTribes".
  const userId = await payeeFor(tx, params.userId);
  const ledgerRow = await tx.tokenLedger.create({
    data: {
      userId,
      projectSlug: params.projectSlug,
      kanbanCardId: params.kanbanCardId ?? null,
      tokens: params.tokens,
      reason: params.reason,
      idempotencyKey: params.idempotencyKey ?? null,
    },
  });
  // Double-entry journal (LedgerJournalEntry, see its schema comment): one
  // MINT leg + one USER leg, sharing this award's transactionId (the
  // TokenLedger row's own id -- already unique and scoped to exactly this one
  // economic event). Always sums to 0.
  await writeMintJournalLegs(tx, {
    transactionId: ledgerRow.id,
    userId,
    projectSlug: params.projectSlug,
    tokenLedgerId: ledgerRow.id,
    gt: null,
    tribeTokens: params.tokens,
    reason: params.reason,
  });
  return ledgerRow;
}

// The stewardship account's own share of an award, e.g. the AI half of work
// done on GitHub (#927). Here, so no caller has to look the account up.
export async function awardStewardTokens(tx: Prisma.TransactionClient, params: Omit<Parameters<typeof awardTokens>[1], "userId">) {
  return awardTokens(tx, { ...params, userId: (await getStewardUser()).id });
}

// An agent's award goes to the stewardship account (steg 14, #526).
async function payeeFor(tx: Prisma.TransactionClient, userId: string): Promise<string> {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!isAgentEmail(user?.email) || user?.email === STEWARD.email) return userId;
  return (await getStewardUser()).id;
}

async function writeMintJournalLegs(
  tx: Prisma.TransactionClient,
  params: {
    transactionId: string;
    userId: string;
    projectSlug: string;
    tokenLedgerId: string;
    // GT legs only for an award from before #527 that still has its mirror.
    gt: { ledgerId: string; tokens: number } | null;
    tribeTokens: number;
    reason: string;
  }
) {
  const gt = params.gt;
  await tx.ledgerJournalEntry.createMany({
    data: [
      {
        transactionId: params.transactionId,
        currency: "TRIBE_TOKEN",
        account: "MINT",
        amount: -params.tribeTokens,
        projectSlug: params.projectSlug,
        tokenLedgerId: params.tokenLedgerId,
        reason: params.reason,
      },
      {
        transactionId: params.transactionId,
        currency: "TRIBE_TOKEN",
        account: "USER",
        amount: params.tribeTokens,
        userId: params.userId,
        projectSlug: params.projectSlug,
        tokenLedgerId: params.tokenLedgerId,
        reason: params.reason,
      },
      ...(gt
        ? [
            {
              transactionId: params.transactionId,
              currency: "GT" as const,
              account: "MINT" as const,
              amount: -gt.tokens,
              gtLedgerId: gt.ledgerId,
              reason: `GT-spegling: ${params.reason}`,
            },
            {
              transactionId: params.transactionId,
              currency: "GT" as const,
              account: "USER" as const,
              amount: gt.tokens,
              userId: params.userId,
              gtLedgerId: gt.ledgerId,
              reason: `GT-spegling: ${params.reason}`,
            },
          ]
        : []),
    ],
  });
}

// The full payout for a card reaching Done through the normal flow: subtask/
// assignee payees, plus the one-time creator and approver bonuses — never
// for one's own work (cardCompletionPayouts, #918). (The site-admin backfill
// tool deliberately does NOT include the creator/approver bonuses — it calls
// computeCardPayees directly instead of this.)
export async function mintCardCompletion(
  tx: Prisma.TransactionClient,
  params: {
    card: { id: string; projectSlug: string; title: string; priority: string; createdById: string; viaAssistantUserId?: string | null; forManyFromId?: string | null };
    tokenValue: number;
    subtasks: SubtaskForPayout[];
    assigneeId: string | null;
    approverId: string;
  }
) {
  const payouts = cardCompletionPayouts({
    title: params.card.title,
    tokenValue: params.tokenValue,
    subtasks: params.subtasks,
    assigneeId: params.assigneeId,
    createdById: params.card.createdById,
    approverId: params.approverId,
    viaAssistantUserId: params.card.viaAssistantUserId,
    forManyFromId: params.card.forManyFromId,
  });
  const reasons = {
    work: `Prioritetsbaserad utbetalning (${params.card.priority}): ${params.card.title}`,
    creator: `Kortskapare-bonus: ${params.card.title}`,
    approver: `Godkännande-bonus: ${params.card.title}`,
  };
  for (const payout of payouts) {
    await awardTokens(tx, {
      userId: payout.userId,
      projectSlug: params.card.projectSlug,
      kanbanCardId: params.card.id,
      tokens: payout.tokens,
      reason: reasons[payout.kind],
    });
  }
  const payees = payouts.filter((p) => p.kind === "work").map(({ userId, tokens }) => ({ userId, tokens }));
  await warnOnManyPayouts(tx, payees.map((p) => p.userId));
  return payees;
}

// #294: someone paid for many cards in a day is worth a human look (token
// farming). Only logged — the payout above stands, and nothing is written.
export const MANY_PAYOUTS_PER_DAY = 10;
async function warnOnManyPayouts(tx: Prisma.TransactionClient, userIds: string[]) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  for (const userId of new Set(userIds)) {
    const cards = await tx.tokenLedger.findMany({
      where: { userId, kanbanCardId: { not: null }, reason: { startsWith: "Prioritetsbaserad utbetalning" }, createdAt: { gte: since } },
      distinct: ["kanbanCardId"],
      select: { kanbanCardId: true },
    });
    if (cards.length > MANY_PAYOUTS_PER_DAY) logger.warn("many card payouts", { userId, cardsLast24h: cards.length });
  }
}

// Undoes every token award tied to a card — used when a card is moved back
// out of Done (see kanbanMove.ts), since the completion it was paid for no
// longer stands. Awards from before #527 also have a GtLedger mirror; those
// use onDelete: SetNull, not Cascade, so they must be deleted explicitly or
// they'd become orphaned rows that still count toward a user's GT balance
// after the Tribe Token award is gone. Returns the
// distinct user ids who had tokens removed, so the caller can notify them.
export async function reverseCardTokens(tx: Prisma.TransactionClient, cardId: string): Promise<string[]> {
  const ledgerRows = await tx.tokenLedger.findMany({
    where: { kanbanCardId: cardId },
    select: { id: true, userId: true, projectSlug: true, tokens: true, reason: true },
  });
  if (ledgerRows.length === 0) return [];

  const ledgerIds = ledgerRows.map((r) => r.id);
  const gtRows = await tx.gtLedger.findMany({
    where: { sourceTokenLedgerId: { in: ledgerIds } },
    select: { id: true, sourceTokenLedgerId: true, tokens: true },
  });
  const gtRowByTokenLedgerId = new Map(gtRows.map((r) => [r.sourceTokenLedgerId, r]));

  // Reversal journal legs first, while the TokenLedger/GtLedger rows being
  // reversed still exist to reference (their FK on this table is
  // onDelete: SetNull — see LedgerJournalEntry's schema comment: a reversal
  // writes NEW opposite-signed legs, it never deletes the original mint
  // legs, so the audit trail always shows what actually happened). Each
  // original award gets its own reversal transactionId, derived
  // deterministically from the award being reversed rather than randomly
  // generated, so it's traceable without needing a lookup.
  for (const row of ledgerRows) {
    // Awards since #527 have no GT mirror: only the Tribe Token legs.
    const gtRow = gtRowByTokenLedgerId.get(row.id);
    await writeMintJournalLegs(tx, {
      transactionId: `reverse:${row.id}`,
      userId: row.userId,
      projectSlug: row.projectSlug,
      tokenLedgerId: row.id,
      gt: gtRow ? { ledgerId: gtRow.id, tokens: -gtRow.tokens } : null,
      tribeTokens: -row.tokens,
      reason: `Återförd: ${row.reason}`,
    });
  }

  await tx.gtLedger.deleteMany({ where: { sourceTokenLedgerId: { in: ledgerIds } } });
  await tx.tokenLedger.deleteMany({ where: { id: { in: ledgerIds } } });

  return [...new Set(ledgerRows.map((r) => r.userId))];
}
