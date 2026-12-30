-- "Vi har tänkt om" (#1100): a new table, nothing existing is changed.
-- CreateEnum
CREATE TYPE "RethinkHow" AS ENUM ('INTERVIEW', 'TEST', 'TOLD', 'OTHER');

-- CreateTable
CREATE TABLE "Rethink" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "phase" "ProjectPhase" NOT NULL,
    "believed" TEXT NOT NULL,
    "learned" TEXT NOT NULL,
    "how" "RethinkHow" NOT NULL,
    "changes" JSONB NOT NULL,
    "writtenById" TEXT NOT NULL,
    "insightById" TEXT NOT NULL,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "payKey" TEXT,
    "readAt" TIMESTAMP(3),
    "readById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rethink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Rethink_decisionId_key" ON "Rethink"("decisionId");

-- CreateIndex
CREATE INDEX "Rethink_projectId_createdAt_idx" ON "Rethink"("projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Rethink_projectId_payKey_key" ON "Rethink"("projectId", "payKey");

-- AddForeignKey
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "ProjectDecision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_writtenById_fkey" FOREIGN KEY ("writtenById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_insightById_fkey" FOREIGN KEY ("insightById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_readById_fkey" FOREIGN KEY ("readById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Nobody reads their own, it pays 20 or nothing, and what pays always holds
-- the phase and month's one place.
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_read_by_other" CHECK ("readById" IS NULL OR ("readById" <> "writtenById" AND "readById" <> "insightById"));
ALTER TABLE "Rethink" ADD CONSTRAINT "Rethink_tokens" CHECK (("tokens" = 0 AND "payKey" IS NULL) OR ("tokens" = 20 AND "payKey" IS NOT NULL));
