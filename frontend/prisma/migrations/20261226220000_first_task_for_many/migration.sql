-- A first task several people can do, each on a card of their own (#1010),
-- and "half an hour" among the times. Additive.
ALTER TYPE "FirstTaskTime" ADD VALUE 'MIN30' BEFORE 'HOUR1';

ALTER TABLE "KanbanCard" ADD COLUMN "forMany" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "forManyFromId" TEXT;

CREATE INDEX "KanbanCard_forManyFromId_idx" ON "KanbanCard"("forManyFromId");

-- The task itself stays open and free: nobody has it, it never moves on, and
-- so it can never pay. Whoever does it has their own card.
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_forMany_open_check"
CHECK (NOT "forMany" OR ("openToPublic" AND "assigneeId" IS NULL AND NOT "firstTaskChoose" AND "column" IN ('BACKLOG', 'TODO')));
