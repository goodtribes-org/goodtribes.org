-- PRD 4i: personal mentors for people 18 or older (self-confirmed). Additive only.

-- CreateEnum
CREATE TYPE "PersonalMentorshipStatus" AS ENUM ('PENDING', 'ACTIVE', 'DECLINED', 'ENDED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "adultConfirmedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PersonalMentorship" (
    "id" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "menteeId" TEXT NOT NULL,
    "message" TEXT,
    "status" "PersonalMentorshipStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "PersonalMentorship_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PersonalMentorship_mentorId_idx" ON "PersonalMentorship"("mentorId");

-- CreateIndex
CREATE INDEX "PersonalMentorship_menteeId_idx" ON "PersonalMentorship"("menteeId");

-- AddForeignKey
ALTER TABLE "PersonalMentorship" ADD CONSTRAINT "PersonalMentorship_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "Mentor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalMentorship" ADD CONSTRAINT "PersonalMentorship_menteeId_fkey" FOREIGN KEY ("menteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
