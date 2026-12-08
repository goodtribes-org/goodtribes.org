import { ownedProjectFate, pickSuccessor } from "@/lib/accountDeletionRules";

const d = (day: number) => new Date(2026, 0, day);

describe("pickSuccessor", () => {
  it("picks the member with the most tokens, then who joined first", () => {
    expect(pickSuccessor([{ userId: "a", tokens: 10, joinedAt: d(1) }, { userId: "b", tokens: 30, joinedAt: d(5) }])).toBe("b");
    expect(pickSuccessor([{ userId: "a", tokens: 0, joinedAt: d(5) }, { userId: "b", tokens: 0, joinedAt: d(2) }])).toBe("b");
    expect(pickSuccessor([])).toBeNull();
  });
});

describe("ownedProjectFate", () => {
  it("passes a shared project on", () => {
    expect(ownedProjectFate({ candidates: [{ userId: "b", tokens: 0, joinedAt: d(1) }], isDraft: false, hasTokenHistory: true })).toEqual({ kind: "transfer", toUserId: "b" });
  });
  it("deletes only a lone draft without token history", () => {
    expect(ownedProjectFate({ candidates: [], isDraft: true, hasTokenHistory: false })).toEqual({ kind: "delete" });
    expect(ownedProjectFate({ candidates: [], isDraft: true, hasTokenHistory: true })).toEqual({ kind: "abandon" });
  });
  it("lets a lone public project look for a new owner", () => {
    expect(ownedProjectFate({ candidates: [], isDraft: false, hasTokenHistory: false })).toEqual({ kind: "abandon" });
  });
});
