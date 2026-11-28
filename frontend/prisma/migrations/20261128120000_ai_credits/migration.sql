-- AI-krediter (#370): the Idé phase's pot, grants and spend per project, and
-- applications for more. Additive only: two enums, two tables.

-- CreateEnum
CREATE TYPE "AiCreditKind" AS ENUM ('PHASE_GRANT', 'GRANTED', 'SPEND');

-- CreateEnum
CREATE TYPE "AiCreditRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "AiCreditEntry" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "AiCreditKind" NOT NULL,
    "amountMicroUsd" INTEGER NOT NULL,
    "feature" TEXT,
    "grantKey" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiCreditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiCreditRequest" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "requestedById" TEXT,
    "credits" INTEGER NOT NULL,
    "motivation" TEXT NOT NULL,
    "status" "AiCreditRequestStatus" NOT NULL DEFAULT 'PENDING',
    "grantedCredits" INTEGER,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiCreditRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiCreditEntry_grantKey_key" ON "AiCreditEntry"("grantKey");

-- CreateIndex
CREATE INDEX "AiCreditEntry_projectId_createdAt_idx" ON "AiCreditEntry"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "AiCreditRequest_status_createdAt_idx" ON "AiCreditRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AiCreditRequest_projectId_createdAt_idx" ON "AiCreditRequest"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "AiCreditEntry" ADD CONSTRAINT "AiCreditEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCreditEntry" ADD CONSTRAINT "AiCreditEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCreditRequest" ADD CONSTRAINT "AiCreditRequest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCreditRequest" ADD CONSTRAINT "AiCreditRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCreditRequest" ADD CONSTRAINT "AiCreditRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

