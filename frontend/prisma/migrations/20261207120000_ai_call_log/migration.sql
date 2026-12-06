-- AI-motorns plan steg 2 (#497): AiCall, one row per AI call, and AiCreditEntry.aiCallId.
-- Additive only: a new table, two enums, one nullable column, indexes and a SET NULL foreign key.
-- Never stores prompts or answers.
-- CreateEnum
CREATE TYPE "AiCallInitiator" AS ENUM ('USER', 'BACKGROUND', 'AGENT');

-- CreateEnum
CREATE TYPE "AiCallOutcome" AS ENUM ('OK', 'FAILED', 'BLOCKED');

-- AlterTable
ALTER TABLE "AiCreditEntry" ADD COLUMN     "aiCallId" TEXT;

-- CreateTable
CREATE TABLE "AiCall" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projectId" TEXT,
    "userId" TEXT,
    "task" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "initiator" "AiCallInitiator" NOT NULL,
    "jobId" TEXT,
    "agentRole" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "webSearches" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER,
    "outcome" "AiCallOutcome" NOT NULL,
    "blockReason" TEXT,
    "chargedTo" TEXT,

    CONSTRAINT "AiCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiCall_createdAt_idx" ON "AiCall"("createdAt");

-- CreateIndex
CREATE INDEX "AiCall_projectId_createdAt_idx" ON "AiCall"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "AiCall_userId_createdAt_idx" ON "AiCall"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AiCall_task_createdAt_idx" ON "AiCall"("task", "createdAt");

-- CreateIndex
CREATE INDEX "AiCreditEntry_aiCallId_idx" ON "AiCreditEntry"("aiCallId");

-- AddForeignKey
ALTER TABLE "AiCreditEntry" ADD CONSTRAINT "AiCreditEntry_aiCallId_fkey" FOREIGN KEY ("aiCallId") REFERENCES "AiCall"("id") ON DELETE SET NULL ON UPDATE CASCADE;

