import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { CANONICAL_HOST } from "@/lib/canonicalHost";

// Pure rules for connecting a member's own assistant over OAuth 2.1 (#590).
// No database here, so all of it is unit-tested.

// HELP (#1071) is not more than SUGGEST but something else: only the one task
// the member said yes to, never the member's own projects.
export type AssistantScopeName = "READ" | "SUGGEST" | "HELP";

export const isAssistantScope = (v: unknown): v is AssistantScopeName => v === "READ" || v === "SUGGEST" || v === "HELP";

export const ACCESS_TOKEN_SECONDS = 60 * 60; // 1 hour
export const REFRESH_TOKEN_DAYS = 30;
export const AUTH_CODE_SECONDS = 10 * 60;
export const MAX_REDIRECT_URIS = 5;

export function randomToken(prefix: string): string {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// PKCE S256 (RFC 7636): BASE64URL(SHA256(verifier)) must equal the challenge.
export function verifyPkce(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const computed = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const given = Buffer.from(challenge);
  return computed.length === given.length && timingSafeEqual(computed, given);
}

export function isValidChallenge(challenge: string | null | undefined): challenge is string {
  return !!challenge && /^[A-Za-z0-9_-]{43}$/.test(challenge);
}

// Where a code may be sent: https anywhere, or http only back to the
// member's own machine (desktop clients). Never a fragment.
export function isAllowedRedirectUri(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 500) return false;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.hash) return false;
  if (u.protocol === "https:") return true;
  return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
}

export type ClientRegistration = { name: string; redirectUris: string[] };

// RFC 7591, the parts we accept. Public clients only.
export function parseRegistration(body: unknown): ClientRegistration | { error: string } {
  if (!body || typeof body !== "object") return { error: "invalid_client_metadata" };
  const b = body as Record<string, unknown>;
  const uris = b.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > MAX_REDIRECT_URIS) return { error: "invalid_redirect_uri" };
  if (!uris.every(isAllowedRedirectUri)) return { error: "invalid_redirect_uri" };
  const method = b.token_endpoint_auth_method;
  if (method !== undefined && method !== "none") return { error: "invalid_client_metadata" };
  const name = typeof b.client_name === "string" && b.client_name.trim() ? b.client_name.trim().slice(0, 80) : "Assistent";
  return { name, redirectUris: uris as string[] };
}

// "read" / "suggest" from the client; anything else, or nothing, is SUGGEST
// offered and the member picks on the consent page.
export function scopeFromRequest(raw: string | null | undefined): AssistantScopeName {
  const parts = (raw ?? "").split(/\s+/);
  if (parts.includes("help") && !parts.includes("suggest")) return "HELP";
  return parts.includes("suggest") || !parts.includes("read") ? "SUGGEST" : "READ";
}

export function scopeString(scope: AssistantScopeName): string {
  return { READ: "read", SUGGEST: "read suggest", HELP: "help" }[scope];
}

// The site's own address as the client sees it: always https://goodtribes.org
// in production, the dev server's host locally.
export function originFrom(host: string | null, proto: string | null): string {
  const h = (host ?? "").split(",")[0].trim().toLowerCase();
  if (!h || h === CANONICAL_HOST || h === `www.${CANONICAL_HOST}`) return `https://${CANONICAL_HOST}`;
  const p = (proto ?? "").split(",")[0].trim() || (h.startsWith("localhost") || h.startsWith("127.") ? "http" : "https");
  return `${p}://${h}`;
}

export function redirectWith(redirectUri: string, params: Record<string, string | null | undefined>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
}
