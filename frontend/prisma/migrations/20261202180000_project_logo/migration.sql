-- #420: an optional logo in front of the project's name.
-- Additive and nullable: existing rows keep NULL, nothing reads it until set.
ALTER TABLE "Project" ADD COLUMN "logoUrl" TEXT;
