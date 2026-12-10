import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";

// Who hears that someone wants to join a project (#645). Normally its leads.
// When every lead is an agent account (none of which can sign in), nobody
// would see it, so it goes to the site admins instead.

/** Pure: the people to tell, given the leads, the agent accounts and the site admins. */
export function pickJoinRequestRecipients(leadIds: string[], agentIds: ReadonlySet<string>, siteAdminIds: string[]): string[] {
  const people = leadIds.filter((id) => !agentIds.has(id));
  return [...new Set(people.length ? people : siteAdminIds)];
}

export async function joinRequestRecipients(leadIds: string[]): Promise<string[]> {
  const agents = await agentUserIds();
  if (leadIds.some((id) => !agents.has(id))) return pickJoinRequestRecipients(leadIds, agents, []);
  const admins = await prisma.user.findMany({ where: { siteRole: { in: ["ADMIN", "OWNER"] }, deletedAt: null }, select: { id: true } });
  return pickJoinRequestRecipients(leadIds, agents, admins.map((a) => a.id));
}
