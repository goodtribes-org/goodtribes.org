import { hasAnySection, newShareToken, shareLinkExpiry, shareLinkState } from "@/lib/profileShare";

describe("profileShare", () => {
  const now = new Date("2026-12-05T12:00:00Z");

  it("is active until it expires, and revoked wins", () => {
    expect(shareLinkState({ expiresAt: new Date("2026-12-06T00:00:00Z"), revokedAt: null }, now)).toBe("active");
    expect(shareLinkState({ expiresAt: now, revokedAt: null }, now)).toBe("expired");
    expect(shareLinkState({ expiresAt: new Date("2027-01-01"), revokedAt: new Date("2026-12-01") }, now)).toBe("revoked");
  });

  it("only offers 30 or 90 days", () => {
    expect(shareLinkExpiry(30, now)?.toISOString()).toBe("2027-01-04T12:00:00.000Z");
    expect(shareLinkExpiry(90, now)?.toISOString()).toBe("2027-03-05T12:00:00.000Z");
    expect(shareLinkExpiry(365, now)).toBeNull();
    expect(shareLinkExpiry(0, now)).toBeNull();
  });

  it("needs at least one section", () => {
    const none = { showContributions: false, showRecommendations: false, showSkills: false, showThanks: false };
    expect(hasAnySection(none)).toBe(false);
    expect(hasAnySection({ ...none, showThanks: true })).toBe(true);
  });

  it("makes long, unique, URL-safe tokens", () => {
    const a = newShareToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newShareToken()).not.toBe(a);
  });
});
