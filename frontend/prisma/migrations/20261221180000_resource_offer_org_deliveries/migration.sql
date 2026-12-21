-- L6 (#882): an offer can be made for an organisation, with a quantity, and
-- the project records what it received and passed on. Additive only.

-- CreateEnum
CREATE TYPE "ResourceDeliveryKind" AS ENUM ('RECEIVED', 'DISTRIBUTED');

-- AlterTable
ALTER TABLE "ProjectResourceOffer" ADD COLUMN "organisationId" TEXT,
ADD COLUMN "quantity" INTEGER;

-- CreateTable
CREATE TABLE "ProjectResourceDelivery" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "kind" "ResourceDeliveryKind" NOT NULL,
    "quantity" INTEGER,
    "note" TEXT,
    "recordedById" TEXT,
    "orgConfirmedAt" TIMESTAMP(3),
    "orgConfirmedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectResourceDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectResourceOffer_organisationId_idx" ON "ProjectResourceOffer"("organisationId");

-- CreateIndex
CREATE INDEX "ProjectResourceDelivery_offerId_idx" ON "ProjectResourceDelivery"("offerId");

-- AddForeignKey
ALTER TABLE "ProjectResourceOffer" ADD CONSTRAINT "ProjectResourceOffer_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectResourceDelivery" ADD CONSTRAINT "ProjectResourceDelivery_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "ProjectResourceOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectResourceDelivery" ADD CONSTRAINT "ProjectResourceDelivery_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectResourceDelivery" ADD CONSTRAINT "ProjectResourceDelivery_orgConfirmedById_fkey" FOREIGN KEY ("orgConfirmedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
