-- Gästlänken till Drömfasen (#617): additive only, two new tables.
-- CreateTable
CREATE TABLE "ProjectGuestLink" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,

    CONSTRAINT "ProjectGuestLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectGuest" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectGuest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectGuestLink_token_key" ON "ProjectGuestLink"("token");

-- CreateIndex
CREATE INDEX "ProjectGuestLink_projectId_idx" ON "ProjectGuestLink"("projectId");

-- CreateIndex
CREATE INDEX "ProjectGuest_linkId_idx" ON "ProjectGuest"("linkId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectGuest_projectId_userId_key" ON "ProjectGuest"("projectId", "userId");

-- AddForeignKey
ALTER TABLE "ProjectGuestLink" ADD CONSTRAINT "ProjectGuestLink_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectGuest" ADD CONSTRAINT "ProjectGuest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectGuest" ADD CONSTRAINT "ProjectGuest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectGuest" ADD CONSTRAINT "ProjectGuest_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ProjectGuestLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

