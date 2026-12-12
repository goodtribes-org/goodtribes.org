-- Besök per sida och dag (#683): one row per route pattern and Swedish day.
CREATE TABLE "PageVisit" (
    "day" DATE NOT NULL,
    "page" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageVisit_pkey" PRIMARY KEY ("day","page")
);

CREATE INDEX "PageVisit_page_idx" ON "PageVisit"("page");
