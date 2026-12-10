import type { ApiKeyScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { isSiteAdminRole } from "@/lib/authz";
import { apiKeyState, expiresAtFor, generateApiKey, hashApiKey, looksLikeApiKey, shouldTouchLastUsed, type ApiKeyLifetime } from "@/lib/apiKeyRules";

// API keys (#588): made and revoked by a site admin on /site-admin/api-keys,
// checked by the admin API (/api/admin/ops, #584) or, for an agent key (#635),
// by /mcp. Only the hash is stored.

/** Makes a key for the user and returns it once; it can't be read back later. */
export async function createApiKey(p: { userId: string; name: string; days: ApiKeyLifetime; scope: ApiKeyScope; agentRole?: string | null }): Promise<{ id: string; key: string }> {
  const { key, hash, prefix } = generateApiKey();
  const row = await prisma.apiKey.create({
    data: { userId: p.userId, name: p.name, keyHash: hash, prefix, scope: p.scope, agentRole: p.agentRole ?? null, expiresAt: expiresAtFor(p.days) },
    select: { id: true },
  });
  logger.info("api key created", { keyId: row.id, userId: p.userId, scope: p.scope, agentRole: p.agentRole ?? null, days: p.days });
  return { id: row.id, key };
}

/** Revokes one of the user's own keys. Returns false if it isn't theirs or already revoked. */
export async function revokeApiKey(id: string, userId: string): Promise<boolean> {
  const { count } = await prisma.apiKey.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (count) logger.info("api key revoked", { keyId: id, userId });
  return count > 0;
}

export async function listApiKeys(userId: string) {
  const rows = await prisma.apiKey.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, prefix: true, scope: true, agentRole: true, expiresAt: true, lastUsedAt: true, revokedAt: true, createdAt: true },
  });
  return rows.map((r) => ({ ...r, state: apiKeyState(r) }));
}

/**
 * The user a key belongs to, if the key is good for the scope: known, not
 * revoked or expired, and its owner still a site admin with a live account.
 * Anything else is null, with no hint of which check failed.
 */
export async function verifyApiKey(key: string, scope: ApiKeyScope): Promise<{ userId: string; keyId: string; agentRole: string | null } | null> {
  if (!looksLikeApiKey(key)) return null;
  const row = await prisma.apiKey.findUnique({
    where: { keyHash: hashApiKey(key) },
    select: { id: true, scope: true, agentRole: true, revokedAt: true, expiresAt: true, lastUsedAt: true, user: { select: { id: true, siteRole: true, deletedAt: true } } },
  });
  if (!row || row.scope !== scope || apiKeyState(row) !== "active") return null;
  if (row.user.deletedAt || !isSiteAdminRole(row.user.siteRole)) return null;
  if (shouldTouchLastUsed(row.lastUsedAt)) {
    void prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return { userId: row.user.id, keyId: row.id, agentRole: row.agentRole };
}
