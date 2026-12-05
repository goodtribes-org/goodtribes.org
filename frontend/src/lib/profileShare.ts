import { randomBytes } from "crypto";

// "Dela med en arbetsgivare" (PRD 4i): a link to someone's profile that only
// those who get it can open. Pure rules here; the page and the actions do the
// database work.

export const SHARE_LINK_DAYS = [30, 90] as const;
export const SHARE_LINK_MAX_ACTIVE = 10;
export const SHARE_LABEL_MAX = 80;

// 32 random bytes, URL-safe: unguessable, and nothing in it points at the person.
export function newShareToken(): string {
  return randomBytes(32).toString("base64url");
}

export type ShareLinkState = "active" | "expired" | "revoked";

export function shareLinkState(link: { expiresAt: Date; revokedAt: Date | null }, now = new Date()): ShareLinkState {
  if (link.revokedAt) return "revoked";
  return link.expiresAt.getTime() > now.getTime() ? "active" : "expired";
}

// Only the offered lengths; anything else is refused rather than clamped.
export function shareLinkExpiry(days: number, now = new Date()): Date | null {
  if (!(SHARE_LINK_DAYS as readonly number[]).includes(days)) return null;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

export type ShareSections = {
  showContributions: boolean;
  showRecommendations: boolean;
  showSkills: boolean;
  showThanks: boolean;
};

export function hasAnySection(s: ShareSections): boolean {
  return s.showContributions || s.showRecommendations || s.showSkills || s.showThanks;
}
