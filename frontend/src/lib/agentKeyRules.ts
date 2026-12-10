import type { AiMode } from "@prisma/client";
import { AGENT_ROLE_KEYS, type AgentRole } from "@/lib/aiAgents";

// Agent keys (#635) as pure rules. A site admin makes a key for one of the
// agent roles; an outside assistant (Claude Code, say) then works on /mcp as
// that agent. lib/agentKeys.ts checks the key, lib/assistantTools.ts the work.

export const isAgentRole = (v: unknown): v is AgentRole => typeof v === "string" && (AGENT_ROLE_KEYS as string[]).includes(v);

export type AgentWorkProject = {
  publishedAt: Date | null;
  removedAt: Date | null;
  hiddenAt: Date | null;
  archivedAt: Date | null;
  aiMode: AiMode | null;
};

/**
 * Where an agent key may read and write: a published project that isn't
 * removed, hidden or archived, and whose team hasn't switched AI off
 * (MANUAL). A draft is private to its members, so an agent never sees one.
 * A project from before AI modes (aiMode null) counts as on, as it does for
 * the platform's own agents.
 */
export function agentMayWorkIn(p: AgentWorkProject): boolean {
  return !!p.publishedAt && !p.removedAt && !p.hiddenAt && !p.archivedAt && p.aiMode !== "MANUAL";
}

/** The same rule as a query, for listing the projects. */
export const AGENT_PROJECT_WHERE = {
  publishedAt: { not: null },
  removedAt: null,
  hiddenAt: null,
  archivedAt: null,
  OR: [{ aiMode: null }, { aiMode: { not: "MANUAL" as AiMode } }],
};

// A card an agent adds waits in the wishlist (BACKLOG) until a person moves it.
export const AGENT_CARD_COLUMN = "BACKLOG";
