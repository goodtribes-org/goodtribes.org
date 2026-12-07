-- CreateEnum
CREATE TYPE "PhaseBonusStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');

-- AlterTable
ALTER TABLE "PhaseGateDecision" ADD COLUMN     "pollId" TEXT,
ADD COLUMN     "recommendation" "PhaseGateOutcome";

-- CreateTable
CREATE TABLE "PhaseBonus" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "gateDecisionId" TEXT NOT NULL,
    "phase" "ProjectPhase" NOT NULL,
    "status" "PhaseBonusStatus" NOT NULL DEFAULT 'PENDING',
    "dueAt" TIMESTAMP(3) NOT NULL,
    "ratePercent" INTEGER,
    "totalTokens" INTEGER,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhaseBonus_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhaseBonus_gateDecisionId_key" ON "PhaseBonus"("gateDecisionId");

-- CreateIndex
CREATE INDEX "PhaseBonus_projectId_phase_idx" ON "PhaseBonus"("projectId", "phase");

-- CreateIndex
CREATE INDEX "PhaseBonus_status_dueAt_idx" ON "PhaseBonus"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhaseGateDecision_pollId_key" ON "PhaseGateDecision"("pollId");

-- AddForeignKey
ALTER TABLE "PhaseGateDecision" ADD CONSTRAINT "PhaseGateDecision_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhaseBonus" ADD CONSTRAINT "PhaseBonus_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhaseBonus" ADD CONSTRAINT "PhaseBonus_gateDecisionId_fkey" FOREIGN KEY ("gateDecisionId") REFERENCES "PhaseGateDecision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

