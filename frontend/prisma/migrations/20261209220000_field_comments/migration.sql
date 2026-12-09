-- Kommentera och föreslå, steg 2 (#595): comments on a field of a project's documents.
-- CreateTable
CREATE TABLE "FieldComment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "parentId" TEXT,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "viaAssistant" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FieldComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FieldComment_projectId_field_idx" ON "FieldComment"("projectId", "field");

-- CreateIndex
CREATE INDEX "FieldComment_parentId_idx" ON "FieldComment"("parentId");

-- AddForeignKey
ALTER TABLE "FieldComment" ADD CONSTRAINT "FieldComment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldComment" ADD CONSTRAINT "FieldComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "FieldComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldComment" ADD CONSTRAINT "FieldComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
