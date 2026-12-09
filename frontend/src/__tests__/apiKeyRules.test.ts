import { apiKeyState, bearerToken, expiresAtFor, generateApiKey, hashApiKey, isApiKeyLifetime, looksLikeApiKey, shouldTouchLastUsed } from "@/lib/apiKeyRules";

// API keys (#588): the format, the hash and when a key is still good.

describe("API key rules", () => {
  it("makes a long random key and stores only its hash", () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.key).not.toBe(b.key);
    expect(looksLikeApiKey(a.key)).toBe(true);
    expect(a.hash).toBe(hashApiKey(a.key));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.key.slice(3));
    expect(a.prefix).toBe(a.key.slice(0, 9));
  });

  it("only our own format is looked up", () => {
    expect(looksLikeApiKey("gt_short")).toBe(false);
    expect(looksLikeApiKey("dev-ops-token")).toBe(false);
    expect(looksLikeApiKey(`xx_${"a".repeat(43)}`)).toBe(false);
  });

  it("reads the bearer token", () => {
    expect(bearerToken("Bearer gt_abc")).toBe("gt_abc");
    expect(bearerToken("gt_abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken("Bearer  ")).toBeNull();
  });

  it("a key is revoked, expired or active", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    expect(apiKeyState({ revokedAt: null, expiresAt: new Date("2026-12-10T00:00:00Z") }, now)).toBe("active");
    expect(apiKeyState({ revokedAt: null, expiresAt: now }, now)).toBe("expired");
    expect(apiKeyState({ revokedAt: now, expiresAt: new Date("2027-01-01T00:00:00Z") }, now)).toBe("revoked");
  });

  it("lifetimes are 30, 90 or 365 days", () => {
    expect(isApiKeyLifetime(90)).toBe(true);
    expect(isApiKeyLifetime(1000)).toBe(false);
    const now = new Date("2026-12-09T12:00:00Z");
    expect(expiresAtFor(30, now).toISOString()).toBe("2027-01-08T12:00:00.000Z");
  });

  it("last used is written at most every five minutes", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    expect(shouldTouchLastUsed(null, now)).toBe(true);
    expect(shouldTouchLastUsed(new Date("2026-12-09T11:58:00Z"), now)).toBe(false);
    expect(shouldTouchLastUsed(new Date("2026-12-09T11:54:00Z"), now)).toBe(true);
  });
});
