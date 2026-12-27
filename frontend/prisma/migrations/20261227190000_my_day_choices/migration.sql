-- Min dag (#1044): where a person has put something themselves, today's goal
-- and today's stars. Two new tables, nothing existing is changed.
CREATE TYPE "DayBox" AS ENUM ('NOW', 'PLAN', 'HELP', 'LATER');

CREATE TABLE "DayChoice" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "box" "DayBox" NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DayChoice_pkey" PRIMARY KEY ("userId", "key")
);

CREATE TABLE "DayPlan" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "goal" TEXT NOT NULL DEFAULT '',
    "stars" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DayPlan_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "DayChoice" ADD CONSTRAINT "DayChoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DayPlan" ADD CONSTRAINT "DayPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
