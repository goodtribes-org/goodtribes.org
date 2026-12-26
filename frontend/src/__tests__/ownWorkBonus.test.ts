import { microTaskText } from "../lib/microTask";
import { cardCompletionPayouts, CREATOR_BONUS_TOKENS, APPROVER_BONUS_TOKENS } from "../lib/payoutMath";

// #918 (Niklas, 2026-12-22): nobody gets the creator or approver bonus for
// their own work. Leads still approve their own cards.
describe("cardCompletionPayouts", () => {
  const base = { title: "Uppgift", tokenValue: 30, subtasks: [], assigneeId: "doer", createdById: "creator", approverId: "lead" };

  it("pays work and both bonuses when three different people are involved", () => {
    expect(cardCompletionPayouts(base)).toEqual([
      { userId: "doer", tokens: 30, kind: "work" },
      { userId: "creator", tokens: CREATOR_BONUS_TOKENS, kind: "creator" },
      { userId: "lead", tokens: APPROVER_BONUS_TOKENS, kind: "approver" },
    ]);
  });

  it("gives a lead approving their own card only the work", () => {
    expect(cardCompletionPayouts({ ...base, assigneeId: "lead", createdById: "lead" })).toEqual([
      { userId: "lead", tokens: 30, kind: "work" },
    ]);
  });

  it("gives no creator bonus to someone who created and did the card", () => {
    const kinds = cardCompletionPayouts({ ...base, createdById: "doer" }).map((p) => `${p.userId}:${p.kind}`);
    expect(kinds).toEqual(["doer:work", "lead:approver"]);
  });

  it("counts a subtask done as own work", () => {
    const payouts = cardCompletionPayouts({
      ...base,
      assigneeId: null,
      subtasks: [{ completedById: "doer" }, { completedById: "lead" }],
    });
    expect(payouts.map((p) => `${p.userId}:${p.kind}`)).toEqual(["doer:work", "lead:work", "creator:creator"]);
  });

  it("counts the approver's own assistant's card as own work", () => {
    const payouts = cardCompletionPayouts({ ...base, viaAssistantUserId: "lead" });
    expect(payouts.some((p) => p.kind === "approver")).toBe(false);
  });

  it("still pays the creator who approves someone else's work both bonuses", () => {
    const payouts = cardCompletionPayouts({ ...base, createdById: "lead" });
    expect(payouts.map((p) => `${p.userId}:${p.kind}`)).toEqual(["doer:work", "lead:creator", "lead:approver"]);
  });

  it("pays no creator bonus for the task of reading the dream, only for approving the answer", () => {
    for (const locale of ["sv", "en"]) {
      const card = { ...base, title: microTaskText(locale).title };
      expect(cardCompletionPayouts({ ...card, createdById: "lead" }).map((p) => `${p.userId}:${p.kind}:${p.tokens}`)).toEqual(["doer:work:30", "lead:approver:5"]);
      expect(cardCompletionPayouts(card).map((p) => p.userId)).toEqual(["doer", "lead"]);
    }
  });

  it("pays both bonuses when nobody is paid for the work", () => {
    const payouts = cardCompletionPayouts({ ...base, assigneeId: null, createdById: "lead" });
    expect(payouts.map((p) => p.kind)).toEqual(["creator", "approver"]);
  });
});
