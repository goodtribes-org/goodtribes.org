-- AI-motorns steg 9 (#552): background fills as jobs. Additive only.
-- CreateEnum
CREATE TYPE "AiJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "AiJob" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "status" "AiJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "maxCalls" INTEGER NOT NULL,
    "maxCostMicroUsd" INTEGER NOT NULL,
    "leaseUntil" TIMESTAMP(3),
    "stopReason" TEXT,
    "cancelRequestedAt" TIMESTAMP(3),
    "cancelRequestedById" TEXT,
    "lastError" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiJob_projectId_kind_createdAt_idx" ON "AiJob"("projectId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "AiJob_status_leaseUntil_idx" ON "AiJob"("status", "leaseUntil");

-- CreateIndex
CREATE INDEX "AiCall_jobId_idx" ON "AiCall"("jobId");

-- AddForeignKey
ALTER TABLE "AiJob" ADD CONSTRAINT "AiJob_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One active (QUEUED/RUNNING) job per project and kind.
CREATE UNIQUE INDEX "AiJob_one_active_per_kind" ON "AiJob"("projectId", "kind") WHERE "status" IN ('QUEUED', 'RUNNING');
