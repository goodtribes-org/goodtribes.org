import { checkVeto, mayChangeVeto, vetoChoices, vetoHolds } from "../lib/founderVetoRules";

describe("grundarens veto (#917)", () => {
  describe("vetoHolds", () => {
    it("NONE never holds, ALWAYS always does", () => {
      expect(vetoHolds("NONE", 100, 100)).toBe(false);
      expect(vetoHolds("ALWAYS", 0, 100)).toBe(true);
    });
    it("WHILE_MAJORITY holds while the founder has more than half", () => {
      expect(vetoHolds("WHILE_MAJORITY", 51, 100)).toBe(true);
      expect(vetoHolds("WHILE_MAJORITY", 50, 100)).toBe(false);
      expect(vetoHolds("WHILE_MAJORITY", 10, 100)).toBe(false);
    });
    it("with no tokens yet the founder has done the most", () => {
      expect(vetoHolds("WHILE_MAJORITY", 0, 0)).toBe(true);
    });
  });

  describe("only loosened, never tightened", () => {
    const joined = { isDraft: false, othersJoined: true };
    it("can go towards less veto", () => {
      expect(mayChangeVeto("ALWAYS", "WHILE_MAJORITY", joined)).toBe(true);
      expect(mayChangeVeto("ALWAYS", "NONE", joined)).toBe(true);
      expect(mayChangeVeto("WHILE_MAJORITY", "NONE", joined)).toBe(true);
    });
    it("never towards more once others are in or it is published", () => {
      expect(mayChangeVeto("NONE", "WHILE_MAJORITY", joined)).toBe(false);
      expect(mayChangeVeto("WHILE_MAJORITY", "ALWAYS", joined)).toBe(false);
      expect(mayChangeVeto("NONE", "ALWAYS", { isDraft: false, othersJoined: false })).toBe(false);
      expect(mayChangeVeto("NONE", "ALWAYS", { isDraft: true, othersJoined: true })).toBe(false);
    });
    it("a draft nobody else has joined may change either way", () => {
      expect(mayChangeVeto("NONE", "ALWAYS", { isDraft: true, othersJoined: false })).toBe(true);
    });
    it("lists the choices", () => {
      expect(vetoChoices("WHILE_MAJORITY", joined)).toEqual(["NONE", "WHILE_MAJORITY"]);
      expect(vetoChoices("NONE", joined)).toEqual(["NONE"]);
    });
  });

  describe("checkVeto", () => {
    const base = { isFounder: true, mode: "WHILE_MAJORITY" as const, founderTokens: 60, totalTokens: 100, hasVote: true, alreadyVetoed: false, reason: "Vi måste vidare" };
    it("lets the founder push a voted decision through with a reason", () => {
      expect(checkVeto(base)).toEqual({ ok: true });
    });
    it("says why not", () => {
      expect(checkVeto({ ...base, isFounder: false })).toEqual({ ok: false, reason: "not_founder" });
      expect(checkVeto({ ...base, founderTokens: 40 })).toEqual({ ok: false, reason: "no_veto" });
      expect(checkVeto({ ...base, mode: "NONE" })).toEqual({ ok: false, reason: "no_veto" });
      expect(checkVeto({ ...base, hasVote: false })).toEqual({ ok: false, reason: "no_vote" });
      expect(checkVeto({ ...base, alreadyVetoed: true })).toEqual({ ok: false, reason: "already" });
      expect(checkVeto({ ...base, reason: "  " })).toEqual({ ok: false, reason: "empty" });
    });
  });
});
