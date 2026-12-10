import { checkRelease, daysUntilAdminMayPick, releaseReason, RELEASE_ADMIN_WAIT_DAYS } from "../lib/releaseDreamRules";

// "Släpp drömmen" vid Drömfasens grind (#618).
describe("letting a dream go", () => {
  const base = { isFounder: true, phase: "IDEA" as const, published: true, released: false, removed: false };

  it("the founder of a published dream in the Dröm phase may", () => {
    expect(checkRelease(base)).toEqual({ ok: true });
    expect(checkRelease({ ...base, phase: "SPRINT" })).toEqual({ ok: true });
  });

  it("nobody else, and not past the Dröm phase", () => {
    expect(checkRelease({ ...base, isFounder: false })).toEqual({ ok: false, error: "not_founder" });
    expect(checkRelease({ ...base, phase: "PILOT" })).toEqual({ ok: false, error: "not_dream_phase" });
  });

  it("a draft is published first; a released or removed one can't be released again", () => {
    expect(checkRelease({ ...base, published: false })).toEqual({ ok: false, error: "not_published" });
    expect(checkRelease({ ...base, released: true })).toEqual({ ok: false, error: "already_released" });
    expect(checkRelease({ ...base, removed: true })).toEqual({ ok: false, error: "removed" });
  });

  it("a site admin may pick after 30 days", () => {
    const at = new Date("2026-12-01T12:00:00Z");
    expect(RELEASE_ADMIN_WAIT_DAYS).toBe(30);
    expect(daysUntilAdminMayPick(at, new Date("2026-12-01T12:00:00Z"))).toBe(30);
    expect(daysUntilAdminMayPick(at, new Date("2026-12-30T13:00:00Z"))).toBe(1);
    expect(daysUntilAdminMayPick(at, new Date("2026-12-31T12:00:00Z"))).toBe(0);
    expect(daysUntilAdminMayPick(at, new Date("2027-02-01T00:00:00Z"))).toBe(0);
  });

  it("the history says it was let go at the gate", () => {
    expect(releaseReason(null)).toBe("Släppt vid Drömfasens grind");
    expect(releaseReason("  Flyttar utomlands ")).toBe("Släppt vid Drömfasens grind: Flyttar utomlands");
  });
});
