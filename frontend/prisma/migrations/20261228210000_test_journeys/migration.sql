-- CreateEnum
CREATE TYPE "TestJourneyNoteKind" AS ENUM ('PAGE', 'STUCK', 'ANSWER', 'SKIPPED');

-- CreateTable
CREATE TABLE "TestJourney" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "hostName" TEXT NOT NULL,
    "openUntil" TIMESTAMP(3) NOT NULL,
    "deleteAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "watch" BOOLEAN NOT NULL DEFAULT false,
    "task" INTEGER NOT NULL DEFAULT 0,
    "question" INTEGER NOT NULL DEFAULT 0,
    "finishedAt" TIMESTAMP(3),
    "stoppedAt" TIMESTAMP(3),
    "wipedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TestJourney_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestJourneyNote" (
    "id" TEXT NOT NULL,
    "journeyId" TEXT NOT NULL,
    "kind" "TestJourneyNoteKind" NOT NULL,
    "task" INTEGER NOT NULL,
    "question" INTEGER,
    "page" TEXT,
    "seconds" INTEGER,
    "text" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TestJourneyNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TestJourney_number_key" ON "TestJourney"("number");

-- CreateIndex
CREATE UNIQUE INDEX "TestJourney_token_key" ON "TestJourney"("token");

-- CreateIndex
CREATE INDEX "TestJourney_deleteAt_idx" ON "TestJourney"("deleteAt");

-- CreateIndex
CREATE INDEX "TestJourneyNote_journeyId_createdAt_idx" ON "TestJourneyNote"("journeyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TestJourneyNote_journeyId_task_question_key" ON "TestJourneyNote"("journeyId", "task", "question");

-- AddForeignKey
ALTER TABLE "TestJourneyNote" ADD CONSTRAINT "TestJourneyNote_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "TestJourney"("id") ON DELETE CASCADE ON UPDATE CASCADE;

