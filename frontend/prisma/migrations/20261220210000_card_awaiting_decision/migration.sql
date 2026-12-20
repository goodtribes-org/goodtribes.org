-- "Väntar på beslut" (#845): a marker on a card, like "Behöver hjälp". The
-- card keeps its column, done status and tokens. The answer is a link to
-- something that already exists in the same project (checked in the app):
-- a decision, a gate decision or a poll, at most one of them.
-- Additive only: seven nullable columns, three foreign keys, three indexes
-- and one CHECK. No existing row changes.

ALTER TABLE "KanbanCard"
  ADD COLUMN "awaitingDecisionAt" TIMESTAMP(3),
  ADD COLUMN "awaitingDecisionById" TEXT,
  ADD COLUMN "awaitingDecisionNote" TEXT,
  ADD COLUMN "awaitingDecisionId" TEXT,
  ADD COLUMN "awaitingGateDecisionId" TEXT,
  ADD COLUMN "awaitingPollId" TEXT,
  ADD COLUMN "awaitingLinkedAt" TIMESTAMP(3);

CREATE INDEX "KanbanCard_awaitingDecisionId_idx" ON "KanbanCard"("awaitingDecisionId");
CREATE INDEX "KanbanCard_awaitingGateDecisionId_idx" ON "KanbanCard"("awaitingGateDecisionId");
CREATE INDEX "KanbanCard_awaitingPollId_idx" ON "KanbanCard"("awaitingPollId");

ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_awaitingDecisionId_fkey" FOREIGN KEY ("awaitingDecisionId") REFERENCES "ProjectDecision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_awaitingGateDecisionId_fkey" FOREIGN KEY ("awaitingGateDecisionId") REFERENCES "PhaseGateDecision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_awaitingPollId_fkey" FOREIGN KEY ("awaitingPollId") REFERENCES "Poll"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- At most one answer link per card.
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_awaiting_one_link"
  CHECK (num_nonnulls("awaitingDecisionId", "awaitingGateDecisionId", "awaitingPollId") <= 1);
