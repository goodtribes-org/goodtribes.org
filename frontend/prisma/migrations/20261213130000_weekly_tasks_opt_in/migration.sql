-- Veckobrevet med uppgifter som passar (#709): the person's own yes to a
-- weekly mail with open tasks that match what they have marked. Off for
-- everyone until they say yes (Niklas, 2026-12-13). Additive only.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "weeklyTasksOptIn" BOOLEAN NOT NULL DEFAULT false;
