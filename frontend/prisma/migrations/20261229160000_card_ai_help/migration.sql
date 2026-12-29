-- "Be om AI-hjälp" on a card (#1071). Only adds: a table, an enum and one more
-- value for what a member's own assistant may do. No existing row changes.

-- CreateEnum
CREATE TYPE "CardAiHelpStatus" AS ENUM ('OPEN', 'DRAFTING', 'CHECKING', 'SENT', 'SAVED', 'DECLINED', 'CLOSED');

-- AlterEnum
ALTER TYPE "AssistantScope" ADD VALUE 'HELP';

-- CreateTable
CREATE TABLE "CardAiHelp" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "askedById" TEXT NOT NULL,
    "need" TEXT NOT NULL,
    "material" TEXT NOT NULL DEFAULT '',
    "links" TEXT[],
    "answerBy" TIMESTAMP(3) NOT NULL,
    "lateToldAt" TIMESTAMP(3),
    "status" "CardAiHelpStatus" NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "changeNote" TEXT,
    "helperId" TEXT,
    "helperUntil" TIMESTAMP(3),
    "draft" TEXT,
    "uncertain" TEXT,
    "checkerId" TEXT,
    "checkerUntil" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),
    "checked" TEXT,
    "changes" TEXT,
    "checkText" TEXT,
    "disagreement" TEXT,
    "sentText" TEXT,
    "sentAt" TIMESTAMP(3),
    "editedAfterCheck" BOOLEAN NOT NULL DEFAULT false,
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardAiHelp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CardAiHelp_cardId_createdAt_idx" ON "CardAiHelp"("cardId", "createdAt");

-- CreateIndex
CREATE INDEX "CardAiHelp_status_answerBy_idx" ON "CardAiHelp"("status", "answerBy");

-- CreateIndex
CREATE INDEX "CardAiHelp_helperId_idx" ON "CardAiHelp"("helperId");

-- CreateIndex
CREATE INDEX "CardAiHelp_checkerId_idx" ON "CardAiHelp"("checkerId");

-- AddForeignKey
ALTER TABLE "CardAiHelp" ADD CONSTRAINT "CardAiHelp_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "KanbanCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One request at a time per card, and per person who reads the answers.
CREATE UNIQUE INDEX "CardAiHelp_one_per_card" ON "CardAiHelp"("cardId") WHERE "status" IN ('OPEN', 'DRAFTING', 'CHECKING', 'SENT');
CREATE UNIQUE INDEX "CardAiHelp_one_per_reader" ON "CardAiHelp"("askedById") WHERE "status" IN ('OPEN', 'DRAFTING', 'CHECKING', 'SENT');

-- Nobody checks their own draft, and there is one correction at most.
ALTER TABLE "CardAiHelp" ADD CONSTRAINT "CardAiHelp_another_checks" CHECK ("checkerId" IS NULL OR "checkerId" <> "helperId");
ALTER TABLE "CardAiHelp" ADD CONSTRAINT "CardAiHelp_versions" CHECK ("version" IN (1, 2));
