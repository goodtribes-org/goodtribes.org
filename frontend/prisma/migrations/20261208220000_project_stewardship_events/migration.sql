-- Steg 17 (#565): a log of who passed a project on, took it away, restored or deleted it.
-- CreateEnum
CREATE TYPE "StewardshipEventKind" AS ENUM ('TRANSFERRED', 'REMOVED', 'RESTORED', 'DELETED', 'ABANDONED', 'UNABANDONED');

-- CreateTable
CREATE TABLE "ProjectStewardshipEvent" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "projectSlug" TEXT NOT NULL,
    "projectTitle" TEXT NOT NULL,
    "kind" "StewardshipEventKind" NOT NULL,
    "actorId" TEXT,
    "fromUserId" TEXT,
    "toUserId" TEXT,
    "reason" TEXT,
    "byAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectStewardshipEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectStewardshipEvent_projectId_createdAt_idx" ON "ProjectStewardshipEvent"("projectId", "createdAt");

