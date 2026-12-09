-- Batch-kön (#585): AI work nobody waits for, sent through the Message Batches API.
CREATE TYPE "AiBatchStatus" AS ENUM ('QUEUED', 'SUBMITTED', 'HANDLING', 'DONE', 'FAILED');

CREATE TABLE "AiBatchRequest" (
    "id" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "initiator" "AiCallInitiator" NOT NULL,
    "jobId" TEXT,
    "projectId" TEXT,
    "userId" TEXT,
    "chargeTarget" JSONB NOT NULL,
    "params" JSONB NOT NULL,
    "handler" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "AiBatchStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "batchId" TEXT,
    "resultType" TEXT,
    "lastError" TEXT,
    "aiCallId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiBatchRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiBatchRequest_status_createdAt_idx" ON "AiBatchRequest"("status", "createdAt");
CREATE INDEX "AiBatchRequest_batchId_idx" ON "AiBatchRequest"("batchId");
CREATE INDEX "AiBatchRequest_projectId_handler_status_idx" ON "AiBatchRequest"("projectId", "handler", "status");

ALTER TABLE "AiCall" ADD COLUMN "viaBatch" BOOLEAN NOT NULL DEFAULT false;
