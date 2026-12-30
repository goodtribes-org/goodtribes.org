import { applicationOutside, campaignOver, profitShares } from "@/lib/fundingRoomRules";

describe("campaignOver", () => {
  const deadline = new Date("2026-12-30T00:00:00Z");
  it("still counts the last day itself", () => {
    expect(campaignOver({ status: "active", deadline }, new Date("2026-12-30T20:00:00Z"))).toBeNull();
    expect(campaignOver({ status: "active", deadline }, new Date("2026-12-31T00:00:00Z"))).toBe("late");
  });
  it("goes on without a last day, and closed is closed", () => {
    expect(campaignOver({ status: "active", deadline: null }, deadline)).toBeNull();
    expect(campaignOver({ status: "closed", deadline: null }, deadline)).toBe("closed");
  });
});

describe("applicationOutside", () => {
  it("never says outside the team what a reviewer thought", () => {
    for (const s of ["draft", "ai_drafted", "changes_requested", "in_review", "approved", "ready_for_review"]) expect(applicationOutside(s)).toBe("writing");
    expect(applicationOutside("review_rejected")).toBeNull();
    expect(applicationOutside("withdrawn")).toBeNull();
    expect(applicationOutside("awarded")).toBe("awarded");
  });
});

describe("profitShares", () => {
  it("always adds up to the whole profit", () => {
    const s = profitShares({ auditedProfitSek: 100_001, proposedOperationsPct: 33.3, proposedImpactFundPct: 33.3 });
    expect(s.operations + s.fund + s.people).toBe(100_001);
  });
});
