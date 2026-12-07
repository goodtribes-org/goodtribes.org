-- #533: the board category the agent picked for a card suggestion.

-- AlterTable
ALTER TABLE "AgentSuggestion" ADD COLUMN     "category" TEXT;
