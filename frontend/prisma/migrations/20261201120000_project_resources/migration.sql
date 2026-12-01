-- CreateTable
CREATE TABLE "ProjectResourceNeed" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "when" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fulfilledAt" TIMESTAMP(3),

    CONSTRAINT "ProjectResourceNeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectResourceOffer" (
    "id" TEXT NOT NULL,
    "needId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectResourceOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectResourceNeed_projectId_idx" ON "ProjectResourceNeed"("projectId");

-- CreateIndex
CREATE INDEX "ProjectResourceOffer_needId_idx" ON "ProjectResourceOffer"("needId");

-- CreateIndex
CREATE INDEX "ProjectResourceOffer_userId_idx" ON "ProjectResourceOffer"("userId");

-- AddForeignKey
ALTER TABLE "ProjectResourceNeed" ADD CONSTRAINT "ProjectResourceNeed_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectResourceOffer" ADD CONSTRAINT "ProjectResourceOffer_needId_fkey" FOREIGN KEY ("needId") REFERENCES "ProjectResourceNeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectResourceOffer" ADD CONSTRAINT "ProjectResourceOffer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
