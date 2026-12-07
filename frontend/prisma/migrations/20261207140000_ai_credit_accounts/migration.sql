-- AI-motorns plan steg 5 (#511): accounts in the credit ledger.
-- Every existing row is a project's row (account defaults to PROJECT) and no
-- amount changes, so every project's balance is the same before and after.

-- CreateEnum
CREATE TYPE "AiCreditAccount" AS ENUM ('PROJECT', 'INTRO_POOL', 'PLATFORM_POOL');

-- AlterEnum
ALTER TYPE "AiCreditKind" ADD VALUE 'POOL_GRANT';

-- AlterTable
ALTER TABLE "AiCreditEntry" ADD COLUMN     "account" "AiCreditAccount" NOT NULL DEFAULT 'PROJECT',
ADD COLUMN     "sourceRef" TEXT,
ALTER COLUMN "projectId" DROP NOT NULL;

-- A project's row has its project; a pool's row has none.
ALTER TABLE "AiCreditEntry" ADD CONSTRAINT "AiCreditEntry_account_project_check"
  CHECK (("account" = 'PROJECT') = ("projectId" IS NOT NULL));

-- Existing grants name their source: the Idé pot, or the application it came from.
UPDATE "AiCreditEntry" SET "sourceRef" = 'idea-pot' WHERE "kind" = 'PHASE_GRANT';
UPDATE "AiCreditEntry" SET "sourceRef" = "grantKey" WHERE "kind" = 'GRANTED' AND "grantKey" LIKE 'request:%';

-- CreateIndex
CREATE INDEX "AiCreditEntry_account_createdAt_idx" ON "AiCreditEntry"("account", "createdAt");
