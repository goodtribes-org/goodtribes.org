-- Steg 14b (#526): the "Behöver hjälp" marker on cards, agents' suggestions and their once-a-day guard.

-- CreateEnum
CREATE TYPE "AgentSuggestionKind" AS ENUM ('STUCK_PROJECT', 'STUCK_CARD', 'SUMMARY', 'NEXT_CARD');

-- CreateEnum
CREATE TYPE "AgentSuggestionStatus" AS ENUM ('OPEN', 'ACCEPTED', 'DISMISSED');

-- AlterTable
ALTER TABLE "KanbanCard" ADD COLUMN     "needsHelpAt" TIMESTAMP(3),
ADD COLUMN     "needsHelpById" TEXT,
ADD COLUMN     "needsHelpNote" TEXT;

-- CreateTable
CREATE TABLE "AgentSuggestion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "kind" "AgentSuggestionKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "cardId" TEXT,
    "stepKey" TEXT,
    "status" "AgentSuggestionStatus" NOT NULL DEFAULT 'OPEN',
    "handledById" TEXT,
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentRun" (
    "projectId" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "ranAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentRun_pkey" PRIMARY KEY ("projectId","job")
);

-- CreateIndex
CREATE INDEX "AgentSuggestion_projectId_status_idx" ON "AgentSuggestion"("projectId", "status");

-- AddForeignKey
ALTER TABLE "AgentSuggestion" ADD CONSTRAINT "AgentSuggestion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

