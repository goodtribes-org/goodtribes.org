-- #834: organisations and challenges in another language, like ProjectTranslation.
-- Additive only: two new tables, nothing existing changes.

-- CreateTable
CREATE TABLE "OrganisationTranslation" (
    "id" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "description" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganisationTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChallengeTranslation" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "supportText" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChallengeTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrganisationTranslation_organisationId_locale_key" ON "OrganisationTranslation"("organisationId", "locale");

-- CreateIndex
CREATE UNIQUE INDEX "ChallengeTranslation_challengeId_locale_key" ON "ChallengeTranslation"("challengeId", "locale");

-- AddForeignKey
ALTER TABLE "OrganisationTranslation" ADD CONSTRAINT "OrganisationTranslation_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeTranslation" ADD CONSTRAINT "ChallengeTranslation_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge"("id") ON DELETE CASCADE ON UPDATE CASCADE;
