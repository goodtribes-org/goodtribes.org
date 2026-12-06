-- Project updates with a status (#469). Additive only: a new enum, two
-- nullable columns and an index. Existing blog posts keep status NULL and
-- show as before.

-- CreateEnum
CREATE TYPE "ProjectUpdateStatus" AS ENUM ('ON_TRACK', 'NEEDS_HELP', 'STILL');

-- AlterTable
ALTER TABLE "BlogPost" ADD COLUMN "status" "ProjectUpdateStatus";

-- AlterTable
ALTER TABLE "Project" ADD COLUMN "updateSnoozedUntil" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "BlogPost_projectSlug_createdAt_idx" ON "BlogPost"("projectSlug", "createdAt");
