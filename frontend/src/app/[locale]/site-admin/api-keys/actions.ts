"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/authz";
import { createApiKey, revokeApiKey } from "@/lib/apiKeys";
import { isApiKeyLifetime } from "@/lib/apiKeyRules";

// /site-admin/api-keys (#588): a site admin's own keys for the admin API.
// Each admin sees and revokes only their own.

export async function createApiKeyAction(name: string, days: number): Promise<{ key: string } | { error: "name" | "lifetime" }> {
  const userId = await requireAdminSession();
  const clean = name.trim().slice(0, 100);
  if (!clean) return { error: "name" };
  if (!isApiKeyLifetime(days)) return { error: "lifetime" };
  const { key } = await createApiKey({ userId, name: clean, days, scope: "ADMIN_OPS" });
  revalidatePath("/site-admin/api-keys");
  return { key };
}

export async function revokeApiKeyAction(id: string): Promise<void> {
  const userId = await requireAdminSession();
  await revokeApiKey(id, userId);
  revalidatePath("/site-admin/api-keys");
}
