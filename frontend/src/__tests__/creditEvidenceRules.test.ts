import { activePeople } from "@/lib/creditEvidenceRules";

describe("underlag för kreditansökan (#538)", () => {
  it("counts each active person once and leaves the agents out", () => {
    expect(activePeople(["anna", "sara", null, "agent"], ["anna", "johan", "agent"], new Set(["agent"]))).toBe(3);
    expect(activePeople([], [], new Set())).toBe(0);
  });
});
