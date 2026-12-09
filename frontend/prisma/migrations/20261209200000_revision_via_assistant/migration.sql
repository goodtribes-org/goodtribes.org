-- #592: a proposed change ("Föreslå en ändring", #290) can come from the
-- member's own assistant (MCP, #590). Additive only.
ALTER TABLE "ProjectRevision" ADD COLUMN "viaAssistant" BOOLEAN NOT NULL DEFAULT false;
