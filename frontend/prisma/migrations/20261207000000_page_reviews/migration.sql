-- Sidor som hålls aktuella (#487): who is responsible for a document and who last confirmed it.

-- CreateTable
CREATE TABLE "PageReview" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "ownerId" TEXT,
    "ownerSince" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

CONSTRAINT "PageReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PageReview_ownerId_idx" ON "PageReview"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "PageReview_projectId_target_key" ON "PageReview"("projectId", "target");

-- AddForeignKey
ALTER TABLE "PageReview" ADD CONSTRAINT "PageReview_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageReview" ADD CONSTRAINT "PageReview_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageReview" ADD CONSTRAINT "PageReview_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
