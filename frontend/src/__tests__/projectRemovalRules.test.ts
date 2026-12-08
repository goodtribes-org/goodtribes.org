import { cleanReason, removalOutcome } from "@/lib/projectRemovalRules";

const base = { isDraft: true, otherMembers: 0, hasTokenHistory: false, byAdmin: false };

describe("removalOutcome", () => {
  it("deletes only a draft nobody else has worked in", () => {
    expect(removalOutcome(base)).toBe("delete");
  });
  it("removes (restorable) as soon as others or tokens are involved, or it's public", () => {
    expect(removalOutcome({ ...base, otherMembers: 1 })).toBe("remove");
    expect(removalOutcome({ ...base, hasTokenHistory: true })).toBe("remove");
    expect(removalOutcome({ ...base, isDraft: false })).toBe("remove");
  });
  it("never deletes for a site admin", () => {
    expect(removalOutcome({ ...base, byAdmin: true })).toBe("remove");
  });
});

describe("cleanReason", () => {
  it("trims, caps and treats blank as missing", () => {
    expect(cleanReason("  spam  ")).toBe("spam");
    expect(cleanReason("   ")).toBeNull();
    expect(cleanReason(null)).toBeNull();
    expect(cleanReason("x".repeat(600))).toHaveLength(500);
  });
});
