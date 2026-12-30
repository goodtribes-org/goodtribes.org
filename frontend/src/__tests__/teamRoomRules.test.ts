import { earlierIds, holdings, teamOrder } from "../lib/teamRoomRules";

// Teamet in one place (#1073).
const d = (n: number) => new Date(2026, 0, n);

test("founders, leads, then the order people came; followers left out", () => {
  const m = [{ id: "c", role: "MEMBER", joinedAt: d(9) }, { id: "f", role: "FOLLOWER", joinedAt: d(1) }, { id: "b", role: "MEMBER", joinedAt: d(3) }, { id: "a", role: "ADMIN", joinedAt: d(8) }, { id: "g", role: "FOUNDER", joinedAt: d(5) }];
  expect(teamOrder(m).map((x) => x.id)).toEqual(["g", "a", "b", "c"]);
});

test("whoever worked here and isn't in the team is named once, never an agent", () => {
  expect(earlierIds(["x", "a", "x", "ai", "y"], new Set(["a"]), new Set(["ai"]))).toEqual(["x", "y"]);
});

test("percent of what counts in a vote; the agents' stand last without one", () => {
  const h = holdings([{ userId: "ai", tokens: 500 }, { userId: "a", tokens: 25 }, { userId: "b", tokens: 75 }, { userId: "c", tokens: 0 }, { userId: "e", tokens: -5 }], new Set(["ai"]));
  expect(h).toEqual([{ userId: "b", tokens: 75, pct: 75 }, { userId: "a", tokens: 25, pct: 25 }, { userId: "ai", tokens: 500, pct: null }]);
  expect(holdings([], new Set())).toEqual([]);
});
