-- #435 del 3: what the coach did in a project when a member pressed one of
-- its offers (Coachen har gjort). Additive only: a new enum and a new table.
-- CreateEnum
CREATE TYPE "CoachDeedKind" AS ENUM ('STEP_DRAFT', 'EMAIL', 'CALL_FOR_HELP', 'DECISION_BRIEF', 'SCHEDULE');

-- CreateTable
CREATE TABLE "CoachDeed" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CoachDeedKind" NOT NULL,
    "subject" TEXT NOT NULL,
    "wikiPageId" TEXT,
    "undoneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoachDeed_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoachDeed_projectId_createdAt_idx" ON "CoachDeed"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "CoachDeed" ADD CONSTRAINT "CoachDeed_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CoachDeed" ADD CONSTRAINT "CoachDeed_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CoachDeed" ADD CONSTRAINT "CoachDeed_wikiPageId_fkey" FOREIGN KEY ("wikiPageId") REFERENCES "WikiPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
