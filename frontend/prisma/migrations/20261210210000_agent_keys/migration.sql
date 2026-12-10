-- Agent keys (#635): an API key that works on /mcp as one of the agent roles.
ALTER TYPE "ApiKeyScope" ADD VALUE 'AGENT';

ALTER TABLE "ApiKey" ADD COLUMN "agentRole" TEXT;

-- AssistantAction now logs either a member's connection or an agent key.
ALTER TABLE "AssistantAction" ALTER COLUMN "connectionId" DROP NOT NULL;
ALTER TABLE "AssistantAction" ADD COLUMN "apiKeyId" TEXT;
CREATE INDEX "AssistantAction_apiKeyId_createdAt_idx" ON "AssistantAction"("apiKeyId", "createdAt");
