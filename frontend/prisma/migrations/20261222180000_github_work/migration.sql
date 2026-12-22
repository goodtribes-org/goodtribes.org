-- GitHub-arbetet räknas och ger tokens (#927, Niklas 2026-12-22).
-- Additive only: one enum and two new tables.

-- CreateEnum
CREATE TYPE "GithubWorkKind" AS ENUM ('ISSUE', 'PULL_REQUEST');

-- CreateTable
CREATE TABLE "GithubWorkSource" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "repo" TEXT NOT NULL,
    "payees" JSONB NOT NULL DEFAULT '{}',
    "payFrom" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GithubWorkSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GithubWork" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "kind" "GithubWorkKind" NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "workers" TEXT[],
    "aiAssisted" BOOLEAN NOT NULL DEFAULT false,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GithubWork_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GithubWorkSource_projectId_repo_key" ON "GithubWorkSource"("projectId", "repo");

-- CreateIndex
CREATE INDEX "GithubWork_sourceId_paidAt_idx" ON "GithubWork"("sourceId", "paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "GithubWork_sourceId_number_key" ON "GithubWork"("sourceId", "number");

-- AddForeignKey
ALTER TABLE "GithubWorkSource" ADD CONSTRAINT "GithubWorkSource_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GithubWork" ADD CONSTRAINT "GithubWork_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "GithubWorkSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

