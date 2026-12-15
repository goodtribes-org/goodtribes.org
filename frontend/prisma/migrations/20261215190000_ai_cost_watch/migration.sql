-- Kostnadsvakten (#734): one row per daily run of the AI cost watch.
CREATE TABLE "AiCostWatchRun" (
    "id" TEXT NOT NULL,
    "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "result" JSONB NOT NULL,
    "alertKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notified" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AiCostWatchRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiCostWatchRun_ranAt_idx" ON "AiCostWatchRun"("ranAt");
