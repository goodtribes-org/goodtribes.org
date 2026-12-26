-- "Sedan sist" på tidslinjen (#996): när en person senast var i projektet.
-- Bara ett tillägg. Raden visas aldrig för någon annan än personen själv.
CREATE TABLE "ProjectVisit" (
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL,
    "sinceAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),

    CONSTRAINT "ProjectVisit_pkey" PRIMARY KEY ("projectId","userId")
);

CREATE INDEX "ProjectVisit_userId_idx" ON "ProjectVisit"("userId");

ALTER TABLE "ProjectVisit" ADD CONSTRAINT "ProjectVisit_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectVisit" ADD CONSTRAINT "ProjectVisit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
