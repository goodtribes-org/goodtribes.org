-- When a card was last handed in for review, and the words that came with it
-- (#1000), so an approval counts for what the lead actually read. Additive.
ALTER TABLE "KanbanCard" ADD COLUMN "handInCommentId" TEXT,
ADD COLUMN "handedInAt" TIMESTAMP(3);
