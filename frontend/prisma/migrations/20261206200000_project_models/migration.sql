-- Förebild (#481): a published project others may start from, and the
-- project a new one started from (credited by name only).

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "modelAllowedAt" TIMESTAMP(3),
ADD COLUMN     "startedFromProjectId" TEXT;

-- CreateIndex
CREATE INDEX "Project_startedFromProjectId_idx" ON "Project"("startedFromProjectId");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_startedFromProjectId_fkey" FOREIGN KEY ("startedFromProjectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
