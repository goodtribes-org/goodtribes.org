import { inScope, isFree, isMine, startScope, type ScopeCard } from "../lib/taskScope";

const card = (c: Partial<ScopeCard>): ScopeCard => ({ column: "TODO", assigneeId: null, ...c });

describe("taskScope", () => {
  it("Mina: open cards the person is responsible for, not Done", () => {
    expect(isMine(card({ assigneeId: "me" }), "me")).toBe(true);
    expect(isMine(card({ assigneeId: "me", column: "DONE" }), "me")).toBe(false);
    expect(isMine(card({ assigneeId: "other" }), "me")).toBe(false);
    expect(isMine(card({ assigneeId: "me" }), null)).toBe(false);
  });

  it("Lediga for a member: unassigned cards in Önskelistan or Att göra", () => {
    expect(isFree(card({}), "me", true)).toBe(true);
    expect(isFree(card({ column: "BACKLOG" }), "me", true)).toBe(true);
    expect(isFree(card({ column: "DOING" }), "me", true)).toBe(false);
    expect(isFree(card({ column: "REVIEW" }), "me", true)).toBe(false);
    expect(isFree(card({ assigneeId: "other" }), "me", true)).toBe(false);
  });

  it("Lediga for someone outside the team: only cards opened to everyone", () => {
    expect(isFree(card({}), "me", false)).toBe(false);
    expect(isFree(card({ openToPublic: true }), "me", false)).toBe(true);
    expect(isFree(card({ openToPublic: true }), null, false)).toBe(false);
  });

  it("starts at Mina, then Lediga, then Alla", () => {
    expect(startScope([card({ assigneeId: "me" }), card({})], "me", true)).toBe("mine");
    expect(startScope([card({ assigneeId: "other" }), card({})], "me", true)).toBe("free");
    expect(startScope([card({ assigneeId: "other" }), card({ column: "DONE" })], "me", true)).toBe("all");
    expect(startScope([], "me", true)).toBe("all");
  });

  it("a direct link or a step filter, or no one signed in, starts at Alla", () => {
    expect(startScope([card({ assigneeId: "me" })], "me", true, { directLink: true })).toBe("all");
    expect(startScope([card({})], null, true)).toBe("all");
  });

  it("inScope follows the scope", () => {
    const mine = card({ assigneeId: "me" });
    expect(inScope(mine, "all", "me", true)).toBe(true);
    expect(inScope(mine, "mine", "me", true)).toBe(true);
    expect(inScope(mine, "free", "me", true)).toBe(false);
  });
});
