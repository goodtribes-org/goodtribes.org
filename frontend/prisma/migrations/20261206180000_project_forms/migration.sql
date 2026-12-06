-- Formulär (#477): forms anyone can answer, and their answers.

-- CreateTable
CREATE TABLE "ProjectForm" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "intro" TEXT,
    "questions" JSONB NOT NULL,
    "askContact" BOOLEAN NOT NULL DEFAULT false,
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectFormResponse" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "consentAt" TIMESTAMP(3),
    "handledAt" TIMESTAMP(3),
    "personalDataErasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectFormResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectForm_slug_key" ON "ProjectForm"("slug");

-- CreateIndex
CREATE INDEX "ProjectForm_projectId_createdAt_idx" ON "ProjectForm"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "ProjectFormResponse_formId_createdAt_idx" ON "ProjectFormResponse"("formId", "createdAt");

-- CreateIndex
CREATE INDEX "ProjectFormResponse_createdAt_idx" ON "ProjectFormResponse"("createdAt");

-- AddForeignKey
ALTER TABLE "ProjectForm" ADD CONSTRAINT "ProjectForm_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectForm" ADD CONSTRAINT "ProjectForm_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectFormResponse" ADD CONSTRAINT "ProjectFormResponse_formId_fkey" FOREIGN KEY ("formId") REFERENCES "ProjectForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
