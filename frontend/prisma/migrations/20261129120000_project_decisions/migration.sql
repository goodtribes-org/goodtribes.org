-- Beslut i tidslinjen (#380): decisions, reactions afterwards (support,
-- question, objection, answer, change) and the card a decision gave rise to.
-- Additive only. Generated with prisma migrate diff against main's schema.

-- CreateEnum
CREATE TYPE "DecisionReactionKind" AS ENUM ('SUPPORT', 'QUESTION', 'OBJECTION', 'COMMENT', 'ANSWER', 'CHANGE');

-- AlterTable
ALTER TABLE "KanbanCard" ADD COLUMN     "decisionId" TEXT;

-- CreateTable
CREATE TABLE "ProjectDecision" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "phase" "ProjectPhase",
    "stepKey" TEXT,
    "title" TEXT NOT NULL,
    "why" TEXT,
    "decidedById" TEXT NOT NULL,
    "pollId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionReaction" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT,
    "gateDecisionId" TEXT,
    "userId" TEXT NOT NULL,
    "kind" "DecisionReactionKind" NOT NULL,
    "text" TEXT,
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DecisionReaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectDecision_pollId_key" ON "ProjectDecision"("pollId");

-- CreateIndex
CREATE INDEX "ProjectDecision_projectId_createdAt_idx" ON "ProjectDecision"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "DecisionReaction_decisionId_createdAt_idx" ON "DecisionReaction"("decisionId", "createdAt");

-- CreateIndex
CREATE INDEX "DecisionReaction_gateDecisionId_createdAt_idx" ON "DecisionReaction"("gateDecisionId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProjectDecision" ADD CONSTRAINT "ProjectDecision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectDecision" ADD CONSTRAINT "ProjectDecision_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectDecision" ADD CONSTRAINT "ProjectDecision_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionReaction" ADD CONSTRAINT "DecisionReaction_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "ProjectDecision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionReaction" ADD CONSTRAINT "DecisionReaction_gateDecisionId_fkey" FOREIGN KEY ("gateDecisionId") REFERENCES "PhaseGateDecision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionReaction" ADD CONSTRAINT "DecisionReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "ProjectDecision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

