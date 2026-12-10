import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  ACCESS_TOKEN_SECONDS, AUTH_CODE_SECONDS, REFRESH_TOKEN_DAYS,
  hashToken, randomToken, scopeString, verifyPkce,
  type AssistantScopeName, type ClientRegistration,
} from "@/lib/assistantOAuthRules";

// OAuth 2.1 for a member's own assistant (#590). Clients register
// themselves (RFC 7591), the member approves on /oauth/authorize, and the
// token endpoint swaps the code for an access and a refresh token. Only
// hashes are stored. The assistant acts as the member, never more.

export async function registerClient(reg: ClientRegistration) {
  const client = await prisma.oAuthClient.create({ data: { id: randomToken("gtc").slice(0, 36), name: reg.name, redirectUris: reg.redirectUris } });
  logger.info("assistant client registered", { clientId: client.id, name: client.name });
  return client;
}

export async function findClient(clientId: string | null | undefined) {
  if (!clientId) return null;
  return prisma.oAuthClient.findUnique({ where: { id: clientId } });
}

export async function createAuthCode(p: { clientId: string; userId: string; scope: AssistantScopeName; redirectUri: string; codeChallenge: string }): Promise<string> {
  const code = randomToken("gtcode");
  await prisma.oAuthCode.create({
    data: { codeHash: hashToken(code), ...p, expiresAt: new Date(Date.now() + AUTH_CODE_SECONDS * 1000) },
  });
  return code;
}

export type TokenResponse = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };
export type TokenError = { error: "invalid_grant" | "invalid_request" | "invalid_client" | "unsupported_grant_type" };

async function issueTokens(connectionId: string, scope: AssistantScopeName): Promise<TokenResponse> {
  const access = randomToken("gta");
  const refresh = randomToken("gtr");
  const now = Date.now();
  await prisma.oAuthToken.createMany({
    data: [
      { tokenHash: hashToken(access), kind: "ACCESS", connectionId, expiresAt: new Date(now + ACCESS_TOKEN_SECONDS * 1000) },
      { tokenHash: hashToken(refresh), kind: "REFRESH", connectionId, expiresAt: new Date(now + REFRESH_TOKEN_DAYS * 86_400_000) },
    ],
  });
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TOKEN_SECONDS, refresh_token: refresh, scope: scopeString(scope) };
}

export async function exchangeCode(p: { code: string; clientId: string; redirectUri: string; verifier: string }): Promise<TokenResponse | TokenError> {
  const row = await prisma.oAuthCode.findUnique({ where: { codeHash: hashToken(p.code) } });
  if (!row || row.usedAt || row.expiresAt <= new Date()) return { error: "invalid_grant" };
  if (row.clientId !== p.clientId || row.redirectUri !== p.redirectUri || !verifyPkce(p.verifier, row.codeChallenge)) return { error: "invalid_grant" };
  // One use only, even if two requests race.
  const used = await prisma.oAuthCode.updateMany({ where: { codeHash: row.codeHash, usedAt: null }, data: { usedAt: new Date() } });
  if (used.count !== 1) return { error: "invalid_grant" };
  const user = await prisma.user.findUnique({ where: { id: row.userId }, select: { deletedAt: true, suspendedAt: true } });
  if (!user || user.deletedAt || user.suspendedAt) return { error: "invalid_grant" };
  const connection = await prisma.assistantConnection.create({ data: { userId: row.userId, clientId: row.clientId, scope: row.scope } });
  logger.info("assistant connected", { connectionId: connection.id, userId: row.userId, clientId: row.clientId, scope: row.scope });
  return issueTokens(connection.id, row.scope);
}

// Refresh tokens rotate: the old one dies when the new pair is made.
export async function refreshTokens(p: { refreshToken: string; clientId: string }): Promise<TokenResponse | TokenError> {
  const row = await prisma.oAuthToken.findUnique({ where: { tokenHash: hashToken(p.refreshToken) }, include: { connection: true } });
  if (!row || row.kind !== "REFRESH" || row.revokedAt || row.expiresAt <= new Date()) return { error: "invalid_grant" };
  if (row.connection.revokedAt || row.connection.clientId !== p.clientId) return { error: "invalid_grant" };
  const revoked = await prisma.oAuthToken.updateMany({ where: { tokenHash: row.tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
  if (revoked.count !== 1) return { error: "invalid_grant" };
  return issueTokens(row.connectionId, row.connection.scope);
}

export async function revokeToken(token: string): Promise<void> {
  await prisma.oAuthToken.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export type AssistantActor = { kind: "member"; connectionId: string; userId: string; scope: AssistantScopeName; clientName: string };

const LAST_USED_WRITE_MS = 5 * 60_000;

// The member behind a bearer token, or null. A revoked connection, a
// deleted or suspended account, or an expired token all end here.
export async function authenticateAssistant(token: string | null): Promise<AssistantActor | null> {
  if (!token || !/^gta_[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = await prisma.oAuthToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { connection: { include: { client: { select: { name: true } }, user: { select: { deletedAt: true, suspendedAt: true } } } } },
  });
  if (!row || row.kind !== "ACCESS" || row.revokedAt || row.expiresAt <= new Date()) return null;
  const c = row.connection;
  if (c.revokedAt || c.user.deletedAt || c.user.suspendedAt) return null;
  if (!c.lastUsedAt || Date.now() - c.lastUsedAt.getTime() > LAST_USED_WRITE_MS) {
    void prisma.assistantConnection.update({ where: { id: c.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return { kind: "member", connectionId: c.id, userId: c.userId, scope: c.scope, clientName: c.client.name };
}

export async function listConnections(userId: string) {
  return prisma.assistantConnection.findMany({
    where: { userId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, scope: true, createdAt: true, lastUsedAt: true, client: { select: { name: true } }, _count: { select: { actions: true } } },
  });
}

export async function revokeConnection(id: string, userId: string): Promise<void> {
  const now = new Date();
  await prisma.$transaction([
    prisma.assistantConnection.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: now } }),
    prisma.oAuthToken.updateMany({ where: { connectionId: id, connection: { userId }, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  logger.info("assistant disconnected", { connectionId: id, userId });
}

export async function revokeAllConnections(userId: string): Promise<void> {
  const now = new Date();
  await prisma.$transaction([
    prisma.assistantConnection.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    prisma.oAuthToken.updateMany({ where: { connection: { userId }, revokedAt: null }, data: { revokedAt: now } }),
  ]);
}

export async function setConnectionScope(id: string, userId: string, scope: AssistantScopeName): Promise<void> {
  await prisma.assistantConnection.updateMany({ where: { id, userId, revokedAt: null }, data: { scope } });
}
