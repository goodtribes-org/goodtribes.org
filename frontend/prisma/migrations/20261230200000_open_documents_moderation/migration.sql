-- Comments and proposed changes on a project's documents can be read by
-- everyone (#1073), so they can be hidden like other open words. Additive.
ALTER TABLE "FieldComment" ADD COLUMN "hiddenAt" TIMESTAMP(3),
ADD COLUMN "hiddenById" TEXT,
ADD COLUMN "hiddenReason" "ContentHideReason";

ALTER TABLE "ProjectRevision" ADD COLUMN "hiddenAt" TIMESTAMP(3),
ADD COLUMN "hiddenById" TEXT,
ADD COLUMN "hiddenReason" "ContentHideReason";
