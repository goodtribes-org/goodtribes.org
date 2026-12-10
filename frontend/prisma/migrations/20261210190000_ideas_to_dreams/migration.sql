-- Idéflödet går upp i Drömfasen, steg 2 (#620, epic #621). DATA + SCHEMA.
--
-- Every Idea becomes a project in the Dröm phase, or points to the project
-- that already drives it, and the Idea tables are dropped. Decided by Niklas
-- 2026-12-10: run at deploy, only the text moves (votes, comments,
-- arguments, revisions, followers and translations are NOT carried over),
-- and everything in one release.
--
-- !!! Needs a fresh pg_dump of production before this deploys: the drop at
-- the end is the only copy of what isn't moved. !!!
--
-- Mapping, in order:
--  1. An idea that a public project already drives (the old
--     promotedToProjectId, or a project with basedOnIdeaId; published, not
--     removed, not hidden) → LegacyIdeaRedirect to that project (promoted
--     first, then the first published). An idea driven only by drafts or
--     private funding-call applications becomes a dream of its own (2.), so
--     its text stays public.
--     The project gets the idea's challenge and featuring if it has none.
--  2. Every other idea → a new project, id 'idea-<idea id>', owned by the
--     author, phase IDEA, aiMode MANUAL, with the idea's text as its
--     description (HTML-escaped), SDG, category, tags, image and dates.
--     A published (non-draft) idea becomes an open dream: published,
--     openForHelpAt and abandonedAt set (anyone may take it on), challenge,
--     featuring and funding call (dreamFundingCallId) kept. A draft idea
--     stays private (a draft project). A hidden idea stays hidden.
--     Like createProjectRecord: a FOUNDER member, the first phase
--     transition and the three channels. No Idé step cards (they can be
--     made from the board).
--  3. Mind maps that hung on an idea (no room) are deleted with it.
--
-- Search: the projects are not in Meilisearch until "Indexera om" on
-- /site-admin (POST /api/meili-sync), which also drops the ideas index.

-- ─── New schema ─────────────────────────────────────────────────────────────

CREATE TABLE "LegacyIdeaRedirect" (
    "ideaId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LegacyIdeaRedirect_pkey" PRIMARY KEY ("ideaId")
);
CREATE INDEX "LegacyIdeaRedirect_projectId_idx" ON "LegacyIdeaRedirect"("projectId");
ALTER TABLE "LegacyIdeaRedirect" ADD CONSTRAINT "LegacyIdeaRedirect_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Project" ADD COLUMN "challengeFeaturedAt" TIMESTAMP(3),
ADD COLUMN "dreamFundingCallId" TEXT;
CREATE INDEX "Project_dreamFundingCallId_idx" ON "Project"("dreamFundingCallId");
ALTER TABLE "Project" ADD CONSTRAINT "Project_dreamFundingCallId_fkey" FOREIGN KEY ("dreamFundingCallId") REFERENCES "FundingCall"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── 1. Ideas that a project already drives ─────────────────────────────────

INSERT INTO "LegacyIdeaRedirect" ("ideaId", "projectId")
SELECT i.id, d.id
FROM "Idea" i
CROSS JOIN LATERAL (
  SELECT p.id FROM "Project" p
  WHERE (p.id = i."promotedToProjectId" OR p."basedOnIdeaId" = i.id)
    AND p."publishedAt" IS NOT NULL AND p."removedAt" IS NULL AND p."hiddenAt" IS NULL
  ORDER BY (p.id = i."promotedToProjectId") DESC, p."publishedAt"
  LIMIT 1
) d
ON CONFLICT ("ideaId") DO NOTHING;

UPDATE "Project" p
SET "challengeId" = i."challengeId",
    "challengeFeaturedAt" = COALESCE(p."challengeFeaturedAt", i."challengeFeaturedAt")
FROM "LegacyIdeaRedirect" r
JOIN "Idea" i ON i.id = r."ideaId"
WHERE p.id = r."projectId" AND p."challengeId" IS NULL AND i."challengeId" IS NOT NULL;

-- ─── 2. Every other idea becomes a project ──────────────────────────────────

CREATE TEMP TABLE idea_move AS
SELECT i.*,
       'idea-' || i.id AS pid,
       COALESCE(NULLIF(btrim(left(btrim(regexp_replace(
         replace(replace(translate(lower(i.title),
           'åäàáâãéèêëíìîïóòôõöøúùûüýñç', 'aaaaaaeeeeiiiioooooouuuuync'), 'æ', 'ae'), 'ß', 'ss'),
         '[^a-z0-9]+', '-', 'g'), '-'), 60), '-'), ''), 'drom') AS base
FROM "Idea" i
WHERE NOT EXISTS (SELECT 1 FROM "LegacyIdeaRedirect" r WHERE r."ideaId" = i.id);

ALTER TABLE idea_move ADD COLUMN slug TEXT;
UPDATE idea_move m SET slug = CASE
  WHEN NOT EXISTS (SELECT 1 FROM "Project" p WHERE p.slug = m.base)
   AND m.id = (SELECT min(o.id) FROM idea_move o WHERE o.base = m.base)
  THEN m.base
  ELSE m.base || '-' || lower(right(m.id, 6))
END;

-- The idea's own words, escaped, as paragraphs: the dream, then the
-- problem and the solution under their own headings.
ALTER TABLE idea_move ADD COLUMN html TEXT;
UPDATE idea_move m SET html = NULLIF(concat_ws('',
  CASE WHEN btrim(coalesce(m.description, '')) <> '' THEN
    '<p>' || replace(regexp_replace(replace(replace(replace(btrim(m.description), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n{2,}', '</p><p>', 'g'), E'\n', '<br>') || '</p>' END,
  CASE WHEN btrim(coalesce(m.problem, '')) <> '' THEN
    '<h3>Utmaningen</h3><p>' || replace(regexp_replace(replace(replace(replace(btrim(m.problem), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n{2,}', '</p><p>', 'g'), E'\n', '<br>') || '</p>' END,
  CASE WHEN btrim(coalesce(m.solution, '')) <> '' THEN
    '<h3>Idén</h3><p>' || replace(regexp_replace(replace(replace(replace(btrim(m.solution), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n{2,}', '</p><p>', 'g'), E'\n', '<br>') || '</p>' END
), '');

INSERT INTO "Project" (
  id, slug, title, summary, description, "imageUrl", category, tags, "sdgGoals",
  "ownerId", "initiatorId", "contentLocale", "aiMode",
  "publishedAt", "openForHelpAt", "abandonedAt",
  "challengeId", "challengeFeaturedAt", "dreamFundingCallId",
  "hiddenAt", "hiddenById", "hiddenReason",
  "createdAt", "updatedAt"
)
SELECT m.pid, m.slug, m.title,
       left(btrim(coalesce(NULLIF(btrim(m.description), ''), NULLIF(btrim(m.problem), ''), m.solution)), 300),
       m.html, m."imageUrl", m.category, m.tags, m."sdgGoals",
       m."authorId", m."authorId", 'sv', 'MANUAL',
       CASE WHEN m.status <> 'draft' THEN m."createdAt" END,
       CASE WHEN m.status <> 'draft' THEN m."createdAt" END,
       CASE WHEN m.status <> 'draft' THEN m."createdAt" END,
       m."challengeId", m."challengeFeaturedAt", m."fundingCallId",
       m."hiddenAt", m."hiddenById", m."hiddenReason",
       m."createdAt", CURRENT_TIMESTAMP
FROM idea_move m
ON CONFLICT DO NOTHING;

INSERT INTO "ProjectMember" (id, "projectId", "userId", role)
SELECT m.pid || '-founder', m.pid, m."authorId", 'FOUNDER'
FROM idea_move m JOIN "Project" p ON p.id = m.pid
ON CONFLICT DO NOTHING;

INSERT INTO "PhaseTransition" (id, "projectId", "fromPhase", "toPhase", "changedById", "changedAt")
SELECT m.pid || '-start', m.pid, NULL, 'IDEA', m."authorId", m."createdAt"
FROM idea_move m JOIN "Project" p ON p.id = m.pid
ON CONFLICT DO NOTHING;

INSERT INTO "Room" (id, type, "projectId", name, "postingPolicy", "order")
SELECT m.pid || '-' || c.name, 'PROJECT_CHANNEL', m.pid, c.name, c.policy::"RoomPostingPolicy", c.ord
FROM idea_move m
JOIN "Project" p ON p.id = m.pid
CROSS JOIN (VALUES ('allmänt', 'ALL_MEMBERS', 0), ('beslut', 'LEADS_ONLY', 1), ('ideer', 'ALL_MEMBERS', 2)) AS c(name, policy, ord)
ON CONFLICT DO NOTHING;

-- The trace "Släpp drömmen" (#618) leaves, for the open ones.
INSERT INTO "ProjectStewardshipEvent" (id, "projectId", "projectSlug", "projectTitle", kind, "actorId", "fromUserId", reason, "createdAt")
SELECT m.pid || '-shared', m.pid, m.slug, m.title, 'ABANDONED', m."authorId", m."authorId", 'Delad som idé i Idéflödet', m."createdAt"
FROM idea_move m JOIN "Project" p ON p.id = m.pid
WHERE m.status <> 'draft'
ON CONFLICT DO NOTHING;

INSERT INTO "LegacyIdeaRedirect" ("ideaId", "projectId")
SELECT m.id, m.pid FROM idea_move m JOIN "Project" p ON p.id = m.pid
ON CONFLICT ("ideaId") DO NOTHING;

-- ─── 3. Mind maps on ideas go with them ─────────────────────────────────────

DELETE FROM "MindMap" WHERE "roomId" IS NULL;

-- ─── Drop Idéflödet ─────────────────────────────────────────────────────────

-- The work table holds a column of type IdeaStatus.
DROP TABLE idea_move;

ALTER TABLE "Idea" DROP CONSTRAINT "Idea_authorId_fkey";

-- DropForeignKey
ALTER TABLE "Idea" DROP CONSTRAINT "Idea_challengeId_fkey";

-- DropForeignKey
ALTER TABLE "Idea" DROP CONSTRAINT "Idea_fundingCallId_fkey";

-- DropForeignKey
ALTER TABLE "Idea" DROP CONSTRAINT "Idea_promotedToProjectId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaArgument" DROP CONSTRAINT "IdeaArgument_authorId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaArgument" DROP CONSTRAINT "IdeaArgument_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaArgumentHelpful" DROP CONSTRAINT "IdeaArgumentHelpful_argumentId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaArgumentHelpful" DROP CONSTRAINT "IdeaArgumentHelpful_userId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaComment" DROP CONSTRAINT "IdeaComment_authorId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaComment" DROP CONSTRAINT "IdeaComment_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaContributor" DROP CONSTRAINT "IdeaContributor_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaContributor" DROP CONSTRAINT "IdeaContributor_userId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaEndorsement" DROP CONSTRAINT "IdeaEndorsement_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaEndorsement" DROP CONSTRAINT "IdeaEndorsement_userId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaFollower" DROP CONSTRAINT "IdeaFollower_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaFollower" DROP CONSTRAINT "IdeaFollower_userId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaRevision" DROP CONSTRAINT "IdeaRevision_decidedById_fkey";

-- DropForeignKey
ALTER TABLE "IdeaRevision" DROP CONSTRAINT "IdeaRevision_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaRevision" DROP CONSTRAINT "IdeaRevision_proposedById_fkey";

-- DropForeignKey
ALTER TABLE "IdeaTranslation" DROP CONSTRAINT "IdeaTranslation_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaVote" DROP CONSTRAINT "IdeaVote_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "IdeaVote" DROP CONSTRAINT "IdeaVote_userId_fkey";

-- DropForeignKey
ALTER TABLE "MindMap" DROP CONSTRAINT "MindMap_ideaId_fkey";

-- DropForeignKey
ALTER TABLE "Project" DROP CONSTRAINT "Project_basedOnIdeaId_fkey";

-- DropForeignKey
ALTER TABLE "Room" DROP CONSTRAINT "Room_convertedToIdeaId_fkey";

-- DropIndex
DROP INDEX "MindMap_ideaId_key";

-- DropIndex
DROP INDEX "Project_basedOnIdeaId_idx";

-- DropIndex
DROP INDEX "Room_convertedToIdeaId_key";

-- AlterTable
ALTER TABLE "MindMap" DROP COLUMN "ideaId";

-- AlterTable
ALTER TABLE "Project" DROP COLUMN "basedOnIdeaId";

-- AlterTable
ALTER TABLE "Room" DROP COLUMN "convertedToIdeaId";

-- DropTable
DROP TABLE "Idea";

-- DropTable
DROP TABLE "IdeaArgument";

-- DropTable
DROP TABLE "IdeaArgumentHelpful";

-- DropTable
DROP TABLE "IdeaComment";

-- DropTable
DROP TABLE "IdeaContributor";

-- DropTable
DROP TABLE "IdeaEndorsement";

-- DropTable
DROP TABLE "IdeaFollower";

-- DropTable
DROP TABLE "IdeaRevision";

-- DropTable
DROP TABLE "IdeaTranslation";

-- DropTable
DROP TABLE "IdeaVote";

-- DropEnum
DROP TYPE "IdeaArgumentSide";

-- DropEnum
DROP TYPE "IdeaHelpRole";

-- DropEnum
DROP TYPE "IdeaRevisionStatus";

-- DropEnum
DROP TYPE "IdeaStatus";
