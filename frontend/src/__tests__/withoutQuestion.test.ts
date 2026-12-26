import { withoutQuestion } from "@/lib/cardAwaitingRules";

it("says that a card waits, never for what, by whom or where it is settled", () => {
  const card = { id: "k", title: "Boka lokal", awaitingDecisionAt: "2026-12-26", awaitingDecisionNote: "Hemlig fråga", awaitingDecisionById: "anna", awaitingDecisionId: "d", awaitingGateDecisionId: "g", awaitingPollId: "p", awaitingLinkedAt: "2026-12-26" };
  expect(withoutQuestion(card)).toEqual({ id: "k", title: "Boka lokal", awaitingDecisionAt: "2026-12-26" });
});
