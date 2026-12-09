-- Interviews through Formulär (#616, epic #621): a form can be the project's
-- interview form, and an answer says how it came in (link, email or a direct
-- interview). Additive only: new columns with defaults, an enum and an index.

-- CreateEnum
CREATE TYPE "FormResponseSource" AS ENUM ('LINK', 'EMAIL', 'DIRECT');

-- AlterTable
ALTER TABLE "ProjectForm" ADD COLUMN     "isInterview" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ProjectFormResponse" ADD COLUMN     "deleteTokenHash" TEXT,
ADD COLUMN     "interviewMode" TEXT,
ADD COLUMN     "interviewerId" TEXT,
ADD COLUMN     "source" "FormResponseSource" NOT NULL DEFAULT 'LINK',
ADD COLUMN     "verdicts" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX "ProjectFormResponse_deleteTokenHash_key" ON "ProjectFormResponse"("deleteTokenHash");

