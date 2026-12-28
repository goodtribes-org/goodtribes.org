-- CreateEnum
CREATE TYPE "MoneyKind" AS ENUM ('IN', 'PROJECTS', 'RUNNING', 'ACTIVITIES', 'WORK');

-- CreateEnum
CREATE TYPE "MoneyPostStatus" AS ENUM ('WAITING', 'POSTED');

-- CreateTable
CREATE TABLE "MoneyPost" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "kind" "MoneyKind" NOT NULL,
    "day" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "why" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paperUrl" TEXT,
    "ledTo" TEXT,
    "status" "MoneyPostStatus" NOT NULL DEFAULT 'WAITING',
    "postedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fixesId" TEXT,

    CONSTRAINT "MoneyPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MoneyApproval" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MoneyApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MoneyPayee" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "MoneyPayee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MoneyQuestion" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answer" TEXT,
    "answeredById" TEXT,
    "answeredAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),
    "hiddenById" TEXT,
    "hiddenReason" "ContentHideReason",

    CONSTRAINT "MoneyQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MoneyPost_fixesId_key" ON "MoneyPost"("fixesId");

-- CreateIndex
CREATE INDEX "MoneyPost_projectId_day_idx" ON "MoneyPost"("projectId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "MoneyApproval_postId_userId_key" ON "MoneyApproval"("postId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "MoneyPayee_postId_userId_key" ON "MoneyPayee"("postId", "userId");

-- CreateIndex
CREATE INDEX "MoneyQuestion_postId_createdAt_idx" ON "MoneyQuestion"("postId", "createdAt");

-- AddForeignKey
ALTER TABLE "MoneyPost" ADD CONSTRAINT "MoneyPost_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyPost" ADD CONSTRAINT "MoneyPost_fixesId_fkey" FOREIGN KEY ("fixesId") REFERENCES "MoneyPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyApproval" ADD CONSTRAINT "MoneyApproval_postId_fkey" FOREIGN KEY ("postId") REFERENCES "MoneyPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyPayee" ADD CONSTRAINT "MoneyPayee_postId_fkey" FOREIGN KEY ("postId") REFERENCES "MoneyPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyPayee" ADD CONSTRAINT "MoneyPayee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyQuestion" ADD CONSTRAINT "MoneyQuestion_postId_fkey" FOREIGN KEY ("postId") REFERENCES "MoneyPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyQuestion" ADD CONSTRAINT "MoneyQuestion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyQuestion" ADD CONSTRAINT "MoneyQuestion_answeredById_fkey" FOREIGN KEY ("answeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- What the pages promise, kept by the database too: an amount is never zero,
-- and a row that is out is never changed (but for what it led to) or removed.
ALTER TABLE "MoneyPost" ADD CONSTRAINT "MoneyPost_amount_not_zero" CHECK ("amount" <> 0);

CREATE FUNCTION "money_post_stays"() RETURNS trigger AS $$
BEGIN
  IF OLD."status" = 'POSTED' AND (TG_OP = 'DELETE' OR (to_jsonb(NEW) - 'ledTo') IS DISTINCT FROM (to_jsonb(OLD) - 'ledTo')) THEN
    RAISE EXCEPTION 'A posted money row can only be corrected by a new row';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "MoneyPost_stays" BEFORE UPDATE OR DELETE ON "MoneyPost" FOR EACH ROW EXECUTE FUNCTION "money_post_stays"();
