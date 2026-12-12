-- Who takes over a released dream (#667): one row per question asked.
CREATE TYPE "DreamHandoverAskBy" AS ENUM ('FOUNDER', 'TOKENS');

CREATE TYPE "DreamHandoverAskStatus" AS ENUM ('OPEN', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED');

CREATE TABLE "DreamHandoverAsk" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "askedBy" "DreamHandoverAskBy" NOT NULL,
    "askedById" TEXT,
    "status" "DreamHandoverAskStatus" NOT NULL DEFAULT 'OPEN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DreamHandoverAsk_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DreamHandoverAsk_projectId_status_idx" ON "DreamHandoverAsk"("projectId", "status");

CREATE INDEX "DreamHandoverAsk_userId_status_idx" ON "DreamHandoverAsk"("userId", "status");

-- At most one open question per project at a time.
CREATE UNIQUE INDEX "DreamHandoverAsk_one_open_per_project" ON "DreamHandoverAsk"("projectId") WHERE "status" = 'OPEN';

ALTER TABLE "DreamHandoverAsk" ADD CONSTRAINT "DreamHandoverAsk_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
