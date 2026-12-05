-- PRD 4i: a link that shares the profile with one employer. Additive only.

-- CreateTable
CREATE TABLE "ProfileShareLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "showContributions" BOOLEAN NOT NULL DEFAULT true,
    "showRecommendations" BOOLEAN NOT NULL DEFAULT true,
    "showSkills" BOOLEAN NOT NULL DEFAULT true,
    "showThanks" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfileShareLink_token_key" ON "ProfileShareLink"("token");

-- CreateIndex
CREATE INDEX "ProfileShareLink_userId_idx" ON "ProfileShareLink"("userId");

-- AddForeignKey
ALTER TABLE "ProfileShareLink" ADD CONSTRAINT "ProfileShareLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
