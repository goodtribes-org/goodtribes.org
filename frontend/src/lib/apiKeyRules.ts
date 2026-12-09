import { createHash, randomBytes } from "crypto";

// API keys (#588) as pure rules: the key format, its hash and when a key is
// still good. lib/apiKeys.ts stores and checks them.

const KEY_PREFIX = "gt_";
const PREFIX_SHOWN = KEY_PREFIX.length + 6;

/** The lifetimes a site admin can pick, in days. */
export const API_KEY_LIFETIMES = [30, 90, 365] as const;
export type ApiKeyLifetime = (typeof API_KEY_LIFETIMES)[number];

export const isApiKeyLifetime = (v: number): v is ApiKeyLifetime => (API_KEY_LIFETIMES as readonly number[]).includes(v);

/** A new key: gt_ + 43 url-safe characters (256 bits). Shown once, never stored. */
export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const key = KEY_PREFIX + randomBytes(32).toString("base64url");
  return { key, hash: hashApiKey(key), prefix: key.slice(0, PREFIX_SHOWN) };
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** Only strings that look like our keys are looked up at all. */
export function looksLikeApiKey(v: string): boolean {
  return /^gt_[A-Za-z0-9_-]{43}$/.test(v);
}

export function bearerToken(header: string | null): string | null {
  return header?.startsWith("Bearer ") ? header.slice(7).trim() || null : null;
}

export type ApiKeyState = "active" | "revoked" | "expired";

export function apiKeyState(k: { revokedAt: Date | null; expiresAt: Date }, now = new Date()): ApiKeyState {
  if (k.revokedAt) return "revoked";
  if (k.expiresAt <= now) return "expired";
  return "active";
}

export function expiresAtFor(days: ApiKeyLifetime, now = new Date()): Date {
  return new Date(now.getTime() + days * 24 * 60 * 60_000);
}

/** lastUsedAt is written at most this often, so a busy key doesn't write on every call. */
export const LAST_USED_WRITE_MS = 5 * 60_000;
export function shouldTouchLastUsed(lastUsedAt: Date | null, now = new Date()): boolean {
  return !lastUsedAt || now.getTime() - lastUsedAt.getTime() >= LAST_USED_WRITE_MS;
}
