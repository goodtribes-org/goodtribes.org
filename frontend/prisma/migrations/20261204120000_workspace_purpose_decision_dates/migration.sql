-- #435 del 2: vision/mission/mål on the project, dates for decisions still to
-- take (Tidsplanen), and the phase an impact figure was reported in.
-- Additive only: new nullable columns and a new table, no existing rows touched.
-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "goals" TEXT,
ADD COLUMN     "mission" TEXT,
ADD COLUMN     "vision" TEXT;

-- AlterTable
ALTER TABLE "ImpactMetric" ADD COLUMN     "phase" "ProjectPhase";

-- AlterTable
ALTER TABLE "ImpactUpdate" ADD COLUMN     "phase" "ProjectPhase";

-- CreateTable
CREATE TABLE "DecisionDate" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "setById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DecisionDate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DecisionDate_projectId_key_key" ON "DecisionDate"("projectId", "key");

-- AddForeignKey
ALTER TABLE "DecisionDate" ADD CONSTRAINT "DecisionDate_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
