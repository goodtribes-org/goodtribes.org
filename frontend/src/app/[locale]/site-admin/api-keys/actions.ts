"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/authz";
import { createApiKey, revokeApiKey } from "@/lib/apiKeys";
import { isApiKeyLifetime } from "@/lib/apiKeyRules";
import { isAgentRole } from "@/lib/agentKeyRules";

// /site-admin/api-keys (#588): a site admin's own keys for the admin API, or
// (#635) agent keys for /mcp, each tied to one agent role. Each admin sees and
// revokes only their own.

export async function createApiKeyAction(name: string, days: number, agentRole: string | null = null): Promise<{ key: string } | { error: "name" | "lifetime" | "role" }> {
  const userId = await requireAdminSession();
  const clean = name.trim().slice(0, 100);
  if (!clean) return { error: "name" };
  if (!isApiKeyLifetime(days)) return { error: "lifetime" };
  if (agentRole !== null && !isAgentRole(agentRole)) return { error: "role" };
  const { key } = await createApiKey({ userId, name: clean, days, scope: agentRole ? "AGENT" : "ADMIN_OPS", agentRole });
  revalidatePath("/site-admin/api-keys");
  return { key };
}

export async function revokeApiKeyAction(id: string): Promise<void> {
  const userId = await requireAdminSession();
  await revokeApiKey(id, userId);
  revalidatePath("/site-admin/api-keys");
}
