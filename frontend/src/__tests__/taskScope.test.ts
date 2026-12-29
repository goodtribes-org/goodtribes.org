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
    // "Läs drömmen" is for someone other than whoever wrote the dream.
    expect(isFree(card({ title: "Läs drömmen och säg vad du tycker", createdById: "me" }), "me", true)).toBe(false);
    expect(isFree(card({ title: "Läs drömmen och säg vad du tycker", createdById: "you" }), "me", true)).toBe(true);
    expect(isFree(card({ column: "REVIEW" }), "me", true)).toBe(false);
    expect(isFree(card({ assigneeId: "other" }), "me", true)).toBe(false);
  });

  it("Lediga for someone outside the team: only cards opened to everyone", () => {
    expect(isFree(card({}), "me", false)).toBe(false);
    expect(isFree(card({ openToPublic: true }), "me", false)).toBe(true);
    // Not signed in: the same ones, taken after signing in (#1073).
    expect(isFree(card({ openToPublic: true }), null, false)).toBe(true);
    expect(isFree(card({}), null, false)).toBe(false);
    expect(isFree(card({}), null, true)).toBe(false);
  });

  it("the team starts at Alla, whatever they have", () => {
    expect(startScope([card({ assigneeId: "me" }), card({})], "me", true)).toBe("all");
    expect(startScope([card({})], "me", true)).toBe("all");
  });

  it("someone from outside starts at Lediga when a card is open to everyone, otherwise Alla", () => {
    expect(startScope([card({ openToPublic: true })], "me", false)).toBe("free");
    expect(startScope([card({})], "me", false)).toBe("all");
    expect(startScope([], "me", false)).toBe("all");
  });

  it("a direct link or a step filter, or no one signed in, starts at Alla", () => {
    expect(startScope([card({ openToPublic: true })], "me", false, { directLink: true })).toBe("all");
    expect(startScope([card({})], null, true)).toBe("all");
    expect(startScope([card({ openToPublic: true })], null, false)).toBe("all");
  });

  it("with filters for guests, someone not signed in starts like anyone from outside", () => {
    expect(startScope([card({ openToPublic: true })], null, false, { guests: true })).toBe("free");
    expect(startScope([card({})], null, false, { guests: true })).toBe("all");
    expect(startScope([], null, false, { guests: true, free: true })).toBe("free");
    expect(startScope([card({ openToPublic: true })], null, false, { guests: true, directLink: true })).toBe("all");
  });

  it("inScope follows the scope", () => {
    const mine = card({ assigneeId: "me" });
    expect(inScope(mine, "all", "me", true)).toBe(true);
    expect(inScope(mine, "mine", "me", true)).toBe(true);
    expect(inScope(mine, "free", "me", true)).toBe(false);
  });
});
