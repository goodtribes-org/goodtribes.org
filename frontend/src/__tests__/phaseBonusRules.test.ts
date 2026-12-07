import { bonusDueAt, bonusLines, bonusRate, isWorkPayout, needsMotivation, recommendationOutcome, settleAction, voteSaysNotDone } from "@/lib/phaseBonusRules";

describe("fasbonus (#535)", () => {
  it("is 10 %, or 20 % with confirmed impact", () => {
    expect(bonusRate(false)).toBe(10);
    expect(bonusRate(true)).toBe(20);
  });

  it("pays each earner their share of what they earned, with no minimum", () => {
    const lines = bonusLines(
      [
        { earnerId: "anna", tokens: 80 },
        { earnerId: "anna", tokens: 40 },
        { earnerId: "sara", tokens: 30 },
        { earnerId: "tiny", tokens: 4 },
        { earnerId: "none", tokens: 0 },
      ],
      10,
    );
    expect(lines).toEqual([
      { earnerId: "anna", earned: 120, bonus: 12 },
      { earnerId: "sara", earned: 30, bonus: 3 },
    ]);
    expect(bonusLines([{ earnerId: "anna", tokens: 120 }], 20)[0].bonus).toBe(24);
  });

  it("leaves out creator and approver bonuses", () => {
    expect(isWorkPayout("Kortskapare-bonus: X")).toBe(false);
    expect(isWorkPayout("Godkännande-bonus: X")).toBe(false);
    expect(isWorkPayout("Uppgift klar: X")).toBe(true);
  });

  it("is due a week after the decision", () => {
    expect(bonusDueAt(new Date("2026-12-01T10:00:00Z")).toISOString()).toBe("2026-12-08T10:00:00.000Z");
  });

  it("waits for the week, pays after it", () => {
    const dueAt = new Date("2026-12-08T10:00:00Z");
    expect(settleAction({ dueAt, now: new Date("2026-12-07T10:00:00Z"), poll: null })).toBe("wait");
    expect(settleAction({ dueAt, now: new Date("2026-12-08T10:00:00Z"), poll: null })).toBe("pay");
  });

  it("waits for an open vote, and a 'no' cancels", () => {
    const dueAt = new Date("2026-12-01T00:00:00Z");
    const now = new Date("2026-12-09T00:00:00Z");
    expect(settleAction({ dueAt, now, poll: { status: "open", votes: [] } })).toBe("wait");
    expect(settleAction({ dueAt, now, poll: { status: "closed", votes: [{ optionOrder: 1, weight: 50 }, { optionOrder: 0, weight: 40 }] } })).toBe("cancel");
    expect(settleAction({ dueAt, now, poll: { status: "closed", votes: [{ optionOrder: 1, weight: 40 }, { optionOrder: 0, weight: 40 }] } })).toBe("pay");
    expect(voteSaysNotDone([])).toBe(false);
  });

  it("needs a reason only against Strategen's recommendation", () => {
    expect(recommendationOutcome("adjust")).toBe("ADJUST");
    expect(recommendationOutcome(undefined)).toBeNull();
    expect(needsMotivation("ADJUST", "CONTINUE", "")).toBe(true);
    expect(needsMotivation("ADJUST", "CONTINUE", "Vi pratade med sex föräldrar")).toBe(false);
    expect(needsMotivation("CONTINUE", "CONTINUE", "")).toBe(false);
    expect(needsMotivation(null, "CONTINUE", "")).toBe(false);
  });
});
