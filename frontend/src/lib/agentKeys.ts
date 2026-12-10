import { getAgentUser, type AgentRole } from "@/lib/aiAgents";
import { verifyApiKey } from "@/lib/apiKeys";
import { isAgentRole } from "@/lib/agentKeyRules";
import type { AssistantActor } from "@/lib/assistantOAuth";

// Agent keys (#635): /mcp worked by an outside assistant as one of the agent
// roles. The key belongs to the site admin who made it, and stops working
// when they're no longer a site admin (verifyApiKey). What is written stands
// in the agent's name; the agent accounts themselves still can't sign in.

export type AgentActor = {
  kind: "agent";
  apiKeyId: string;
  // The site admin who made the key and answers for it.
  ownerId: string;
  role: AgentRole;
  // The agent's own user: the author of everything the key writes.
  userId: string;
  scope: "SUGGEST";
  clientName: string;
};

export type McpActor = AssistantActor | AgentActor;

export async function authenticateAgentKey(token: string | null): Promise<AgentActor | null> {
  if (!token) return null;
  const key = await verifyApiKey(token, "AGENT");
  if (!key || !isAgentRole(key.agentRole)) return null;
  const agent = await getAgentUser(key.agentRole);
  return { kind: "agent", apiKeyId: key.keyId, ownerId: key.userId, role: key.agentRole, userId: agent.id, scope: "SUGGEST", clientName: agent.name ?? key.agentRole };
}

/** The log columns and rate-limit key for whoever is calling. */
export function actorRef(actor: McpActor): { connectionId: string | null; apiKeyId: string | null; rateKey: string } {
  return actor.kind === "agent"
    ? { connectionId: null, apiKeyId: actor.apiKeyId, rateKey: `key:${actor.apiKeyId}` }
    : { connectionId: actor.connectionId, apiKeyId: null, rateKey: actor.connectionId };
}
