-- CreateEnum
CREATE TYPE "JourneyWish" AS ENUM ('LEARN', 'EARN', 'LIVE');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "journeyWish" "JourneyWish";

-- CreateTable
CREATE TABLE "JourneyNote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "text" TEXT,
    "shown" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JourneyNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "JourneyNote_userId_key_key" ON "JourneyNote"("userId", "key");

-- AddForeignKey
ALTER TABLE "JourneyNote" ADD CONSTRAINT "JourneyNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

