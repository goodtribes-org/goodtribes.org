import {
  afterDelivery, checkWebhookUrl, decryptSecret, encryptSecret, isPrivateAddress,
  newWebhookSecret, signDelivery, verifyDelivery, WEBHOOK_FAILURE_LIMIT,
} from "../lib/orgWebhookRules";

// Webhooks för organisationer (#609): what may be called, and how it's signed.
describe("org webhook rules", () => {
  beforeAll(() => { process.env.AUTH_SECRET = process.env.AUTH_SECRET || "test-secret"; });

  it("refuses private, loopback, link-local and reserved addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fc00::1", "fd12::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "not-an-ip"]) {
      expect([ip, isPrivateAddress(ip)]).toEqual([ip, true]);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700::1111", "::ffff:8.8.8.8"]) {
      expect([ip, isPrivateAddress(ip)]).toEqual([ip, false]);
    }
  });

  it("accepts only public https addresses without credentials", () => {
    expect(checkWebhookUrl("https://hooks.example.org/gt#x")).toEqual({ ok: true, url: "https://hooks.example.org/gt" });
    expect(checkWebhookUrl("http://hooks.example.org")).toEqual({ ok: false, reason: "not_https" });
    expect(checkWebhookUrl("nonsense")).toEqual({ ok: false, reason: "invalid" });
    expect(checkWebhookUrl("https://u:p@example.org")).toEqual({ ok: false, reason: "credentials" });
    for (const u of ["https://localhost/x", "https://a.localhost", "https://db.internal", "https://printer.local", "https://intranet", "https://127.0.0.1", "https://[::1]/x", "https://169.254.169.254/latest"]) {
      expect([u, checkWebhookUrl(u)]).toEqual([u, { ok: false, reason: "private" }]);
    }
  });

  it("signs over timestamp and body, and a receiver can verify it", () => {
    const secret = newWebhookSecret();
    const body = JSON.stringify({ event: "webhook.test" });
    const sig = signDelivery(secret, 1700000000, body);
    expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(verifyDelivery(secret, 1700000000, body, sig)).toBe(true);
    expect(verifyDelivery(secret, 1700000001, body, sig)).toBe(false);
    expect(verifyDelivery(secret, 1700000000, body + " ", sig)).toBe(false);
    expect(verifyDelivery(newWebhookSecret(), 1700000000, body, sig)).toBe(false);
  });

  it("keeps the secret encrypted at rest", () => {
    const secret = newWebhookSecret();
    const stored = encryptSecret(secret);
    expect(stored).not.toContain(secret);
    expect(encryptSecret(secret)).not.toBe(stored); // a fresh IV each time
    expect(decryptSecret(stored)).toBe(secret);
    const [iv, tag, data] = stored.split(".");
    // Always another first character: the text is random, so a fixed ending can be the one it already had.
    expect(() => decryptSecret([iv, tag, (data[0] === "A" ? "B" : "A") + data.slice(1)].join("."))).toThrow();
  });

  it("switches off after the failure limit, and a success resets the count", () => {
    expect(afterDelivery(5, true)).toEqual({ failuresInRow: 0, disable: false });
    expect(afterDelivery(0, false)).toEqual({ failuresInRow: 1, disable: false });
    expect(afterDelivery(WEBHOOK_FAILURE_LIMIT - 1, false)).toEqual({ failuresInRow: WEBHOOK_FAILURE_LIMIT, disable: true });
  });
});
