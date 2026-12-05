-- PRD 4h: members choose to be shown on their organisation's page, and mark
-- project work done on their employer's time. Additive only.

-- AlterTable
ALTER TABLE "OrganisationMember" ADD COLUMN "showOnPage" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ProjectMember" ADD COLUMN "onBehalfOfOrgId" TEXT;

-- CreateIndex
CREATE INDEX "ProjectMember_onBehalfOfOrgId_idx" ON "ProjectMember"("onBehalfOfOrgId");

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_onBehalfOfOrgId_fkey" FOREIGN KEY ("onBehalfOfOrgId") REFERENCES "Organisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
