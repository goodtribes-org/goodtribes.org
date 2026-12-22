-- Grundarens veto (#917, Niklas 2026-12-22). Additive only: a new enum and
-- column (existing projects get WHILE_MAJORITY, the closest to today's
-- order), and two enum values. Hand-written from a schema-to-schema diff.

-- CreateEnum
CREATE TYPE "FounderVeto" AS ENUM ('NONE', 'WHILE_MAJORITY', 'ALWAYS');

-- AlterEnum
ALTER TYPE "DecisionReactionKind" ADD VALUE 'VETO';

-- AlterEnum
ALTER TYPE "StewardshipEventKind" ADD VALUE 'VETO_CHANGED';

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "founderVeto" "FounderVeto" NOT NULL DEFAULT 'WHILE_MAJORITY';
