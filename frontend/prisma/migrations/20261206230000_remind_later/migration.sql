-- Påminn senare (#485): notifications get a time they're shown, and rows in
-- Att göra can be pushed for a person.

-- Existing notifications are shown at the time they were made.
ALTER TABLE "Notification" ADD COLUMN "shownAt" TIMESTAMP(3);
UPDATE "Notification" SET "shownAt" = "createdAt";
ALTER TABLE "Notification" ALTER COLUMN "shownAt" SET NOT NULL;
ALTER TABLE "Notification" ALTER COLUMN "shownAt" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "Notification_userId_shownAt_idx" ON "Notification"("userId", "shownAt");

-- CreateTable
CREATE TABLE "TodoSnooze" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TodoSnooze_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TodoSnooze_userId_key_key" ON "TodoSnooze"("userId", "key");

-- AddForeignKey
ALTER TABLE "TodoSnooze" ADD CONSTRAINT "TodoSnooze_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
