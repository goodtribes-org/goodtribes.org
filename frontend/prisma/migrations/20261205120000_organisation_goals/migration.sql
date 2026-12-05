-- PRD 4g: an organisation's goals, each gathering projects it started or
-- supports. Additive only: two new tables.
-- CreateTable
CREATE TABLE "OrganisationGoal" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "why" TEXT,
    "targetYear" INTEGER,
    "leadUserId" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganisationGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganisationGoalProject" (
    "goalId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganisationGoalProject_pkey" PRIMARY KEY ("goalId","projectId")
);

-- CreateIndex
CREATE INDEX "OrganisationGoal_organisationId_idx" ON "OrganisationGoal"("organisationId");

-- CreateIndex
CREATE INDEX "OrganisationGoalProject_projectId_idx" ON "OrganisationGoalProject"("projectId");

-- AddForeignKey
ALTER TABLE "OrganisationGoal" ADD CONSTRAINT "OrganisationGoal_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganisationGoal" ADD CONSTRAINT "OrganisationGoal_leadUserId_fkey" FOREIGN KEY ("leadUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganisationGoalProject" ADD CONSTRAINT "OrganisationGoalProject_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "OrganisationGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganisationGoalProject" ADD CONSTRAINT "OrganisationGoalProject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

