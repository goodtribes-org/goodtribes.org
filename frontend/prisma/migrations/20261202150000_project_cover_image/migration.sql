-- #278: an optional wide background picture behind the project card.
-- Additive and nullable: existing rows keep NULL, nothing reads it until set.
ALTER TABLE "Project" ADD COLUMN "coverImageUrl" TEXT;
