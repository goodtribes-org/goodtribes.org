-- Who may approve their own tasks (#1113). Off for everyone; the founder gives it.
-- AlterEnum
ALTER TYPE "StewardshipEventKind" ADD VALUE 'OWN_APPROVAL_GIVEN';
ALTER TYPE "StewardshipEventKind" ADD VALUE 'OWN_APPROVAL_TAKEN';

-- AlterTable
ALTER TABLE "ProjectMember" ADD COLUMN "mayApproveOwn" BOOLEAN NOT NULL DEFAULT false;
