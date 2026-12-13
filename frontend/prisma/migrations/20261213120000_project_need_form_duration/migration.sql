-- Behov med form och tid (#708): what kind of help a project wants for a
-- sought skill, for how long, and a line about it. Additive only: two enums
-- and three nullable columns on ProjectSkill; existing rows keep NULL.

-- CreateEnum
CREATE TYPE "NeedForm" AS ENUM ('ADVICE', 'COCREATOR', 'TASK');

-- CreateEnum
CREATE TYPE "NeedDuration" AS ENUM ('ONCE', 'WEEKS', 'ONGOING');

-- AlterTable
ALTER TABLE "ProjectSkill" ADD COLUMN     "duration" "NeedDuration",
ADD COLUMN     "form" "NeedForm",
ADD COLUMN     "note" VARCHAR(200);
