-- Steg 15 (#563): taking a project away marks it instead of deleting it.
ALTER TABLE "Project" ADD COLUMN "removedAt" TIMESTAMP(3),
ADD COLUMN "removedById" TEXT,
ADD COLUMN "removedReason" TEXT;
