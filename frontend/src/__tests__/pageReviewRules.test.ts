import { monthsBefore, parseReviewTarget, reviewDue, reviewState, reviewTargetKey } from "../lib/pageReviewRules";

const NOW = new Date("2026-12-06T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

describe("targets", () => {
  it("parses and rebuilds the three kinds", () => {
    for (const k of ["leanCanvas", "impactModel", "wiki:cm123"]) expect(reviewTargetKey(parseReviewTarget(k)!)).toBe(k);
    expect(parseReviewTarget("wiki:")).toBeNull();
    expect(parseReviewTarget("canvas")).toBeNull();
    expect(parseReviewTarget(7)).toBeNull();
  });
});

describe("reviewState", () => {
  it("is none until someone confirms", () => {
    expect(reviewState(null, ago(1), NOW)).toEqual({ status: "none", changedSince: false });
    expect(reviewState({ reviewedAt: null }, ago(1), NOW).status).toBe("none");
  });
  it("is fresh for six months, then stale", () => {
    expect(reviewState({ reviewedAt: ago(170) }, null, NOW).status).toBe("fresh");
    expect(reviewState({ reviewedAt: ago(190) }, null, NOW).status).toBe("stale");
    expect(monthsBefore(NOW).toISOString().slice(0, 10)).toBe("2026-06-06");
  });
  it("notices a change after the review, not one saved in the same minute", () => {
    const at = ago(10);
    expect(reviewState({ reviewedAt: at }, new Date(at.getTime() + 30_000), NOW).changedSince).toBe(false);
    expect(reviewState({ reviewedAt: at }, ago(2), NOW).changedSince).toBe(true);
  });
});

describe("reviewDue", () => {
  it("needs someone responsible", () => {
    expect(reviewDue({ ownerId: null, ownerSince: null, reviewedAt: ago(400) }, NOW)).toBe(false);
  });
  it("counts from the last review, or from taking it on", () => {
    expect(reviewDue({ ownerId: "u", ownerSince: ago(400), reviewedAt: ago(30) }, NOW)).toBe(false);
    expect(reviewDue({ ownerId: "u", ownerSince: ago(400), reviewedAt: ago(200) }, NOW)).toBe(true);
    expect(reviewDue({ ownerId: "u", ownerSince: ago(200), reviewedAt: null }, NOW)).toBe(true);
    expect(reviewDue({ ownerId: "u", ownerSince: ago(20), reviewedAt: null }, NOW)).toBe(false);
  });
});
