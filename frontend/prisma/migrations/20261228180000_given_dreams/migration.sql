-- CreateEnum
CREATE TYPE "GivenDreamStatus" AS ENUM ('WAITING', 'SHOWN', 'HIDDEN');

-- CreateEnum
CREATE TYPE "GivenDreamHideReason" AS ENUM ('POINTS_OUT', 'HARMFUL', 'UNCLEAR', 'OTHER');

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "givenDreamId" TEXT;

-- CreateTable
CREATE TABLE "GivenDream" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "original" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'sv',
    "status" "GivenDreamStatus" NOT NULL DEFAULT 'WAITING',
    "hideReason" "GivenDreamHideReason",
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GivenDream_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GivenDreamThought" (
    "id" TEXT NOT NULL,
    "dreamId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hiddenAt" TIMESTAMP(3),
    "hiddenById" TEXT,
    "hiddenReason" "ContentHideReason",

    CONSTRAINT "GivenDreamThought_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GivenDream_status_createdAt_idx" ON "GivenDream"("status", "createdAt");

-- CreateIndex
CREATE INDEX "GivenDreamThought_dreamId_createdAt_idx" ON "GivenDreamThought"("dreamId", "createdAt");

-- CreateIndex
CREATE INDEX "Project_givenDreamId_idx" ON "Project"("givenDreamId");

-- AddForeignKey
ALTER TABLE "GivenDreamThought" ADD CONSTRAINT "GivenDreamThought_dreamId_fkey" FOREIGN KEY ("dreamId") REFERENCES "GivenDream"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GivenDreamThought" ADD CONSTRAINT "GivenDreamThought_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_givenDreamId_fkey" FOREIGN KEY ("givenDreamId") REFERENCES "GivenDream"("id") ON DELETE SET NULL ON UPDATE CASCADE;

