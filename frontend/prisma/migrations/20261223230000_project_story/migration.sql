-- Hjälp att berätta projektets historia (#968, Niklas 2026-12-23). Additive
-- only: a new enum and table, and two nullable columns on Project.

-- CreateEnum
CREATE TYPE "StoryPartKind" AS ENUM ('DREAM', 'WHY', 'MEETING', 'SETBACK', 'JOINED', 'RESULT');

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "storyAskAfter" TIMESTAMP(3),
ADD COLUMN     "storyColor" TEXT;

-- CreateTable
CREATE TABLE "ProjectStoryPart" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "StoryPartKind" NOT NULL,
    "heading" TEXT,
    "text" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectStoryPart_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectStoryPart_projectId_createdAt_idx" ON "ProjectStoryPart"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProjectStoryPart" ADD CONSTRAINT "ProjectStoryPart_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectStoryPart" ADD CONSTRAINT "ProjectStoryPart_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
