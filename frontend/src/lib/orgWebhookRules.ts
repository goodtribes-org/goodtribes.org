import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { isIP } from "net";

// Pure rules for organisations' webhooks (#609): which events exist, which
// addresses may be called, how a delivery is signed and how the secret is kept.

export const ORG_WEBHOOK_EVENTS = ["challenge.idea_shared", "challenge.idea_driven"] as const;
export type OrgWebhookEvent = (typeof ORG_WEBHOOK_EVENTS)[number] | "webhook.test";

export const MAX_WEBHOOKS_PER_ORG = 5;
/** Failed deliveries in a row before a webhook is switched off. */
export const WEBHOOK_FAILURE_LIMIT = 20;
export const WEBHOOK_TIMEOUT_MS = 10_000;

export function isOrgWebhookEvent(e: string): e is (typeof ORG_WEBHOOK_EVENTS)[number] {
  return (ORG_WEBHOOK_EVENTS as readonly string[]).includes(e);
}

// ─── Addresses ──────────────────────────────────────────────────────────────

function ipv4Parts(ip: string): number[] | null {
  const parts = ip.split(".").map(Number);
  return parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? parts : null;
}

/**
 * An address a webhook must never reach: loopback, private networks,
 * link-local (cloud metadata), carrier-grade NAT, multicast and reserved.
 * Checked on every connection, so a name can't resolve to one later.
 */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ipv4Parts(ip)!;
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    if (lower === "::" || lower === "::1") return true;
    const first = parseInt(lower.split(":")[0] || "0", 16);
    return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
  }
  return true; // not an address at all
}

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: "invalid" | "not_https" | "credentials" | "private" };

/** Whether an address may be saved as a webhook. Resolved addresses are checked again at delivery. */
export function checkWebhookUrl(raw: string): UrlCheck {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (u.protocol !== "https:") return { ok: false, reason: "not_https" };
  if (u.username || u.password) return { ok: false, reason: "credentials" };
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return { ok: false, reason: "private" };
  if (isIP(host) && isPrivateAddress(host)) return { ok: false, reason: "private" };
  if (!isIP(host) && !host.includes(".")) return { ok: false, reason: "private" };
  u.hash = "";
  return { ok: true, url: u.toString() };
}

// ─── Signing ────────────────────────────────────────────────────────────────

export function newWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString("base64url")}`;
}

/** The X-GoodTribes-Signature header: HMAC-SHA256 over "<timestamp>.<body>". */
export function signDelivery(secret: string, timestamp: number, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

/** What a receiver does (and what the docs on the page show). */
export function verifyDelivery(secret: string, timestamp: number, body: string, signature: string): boolean {
  const expected = Buffer.from(signDelivery(secret, timestamp, body));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// ─── The secret at rest ─────────────────────────────────────────────────────

function key(): Buffer {
  const base = process.env.WEBHOOK_SECRET_KEY || process.env.AUTH_SECRET;
  if (!base) throw new Error("AUTH_SECRET is not set");
  return createHash("sha256").update(`goodtribes-webhooks:${base}`).digest();
}

export function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(stored: string): string {
  const [iv, tag, data] = stored.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** After a delivery: count failures in a row; switch off at the limit. */
export function afterDelivery(failuresInRow: number, ok: boolean): { failuresInRow: number; disable: boolean } {
  if (ok) return { failuresInRow: 0, disable: false };
  const next = failuresInRow + 1;
  return { failuresInRow: next, disable: next >= WEBHOOK_FAILURE_LIMIT };
}
