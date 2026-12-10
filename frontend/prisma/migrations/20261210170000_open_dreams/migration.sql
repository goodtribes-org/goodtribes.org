-- Öppen för hjälp (#619): a dream shared so anyone may help, and the challenge it answers. Additive only.
-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "challengeId" TEXT,
ADD COLUMN     "openForHelpAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Project_challengeId_idx" ON "Project"("challengeId");

-- CreateIndex
CREATE INDEX "Project_openForHelpAt_idx" ON "Project"("openForHelpAt");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

