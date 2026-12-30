import { takesVotes, tally, votesAreValid, winner } from "../lib/pollRules";

const own = new Set(["a", "b"]);
const opts = [{ id: "a", label: "Ja", description: null }, { id: "b", label: "Nej", description: null }];

test("a vote is a positive share of the poll's own options, each once", () => {
  expect(votesAreValid([{ optionId: "a", weight: 5 }, { optionId: "b", weight: 1 }], own)).toBe(true);
  expect(votesAreValid([], own)).toBe(true);
  expect(votesAreValid([{ optionId: "a", weight: -5 }], own)).toBe(false);
  expect(votesAreValid([{ optionId: "a", weight: 0 }], own)).toBe(false);
  expect(votesAreValid([{ optionId: "a", weight: NaN }], own)).toBe(false);
  expect(votesAreValid([{ optionId: "a", weight: Infinity }], own)).toBe(false);
  expect(votesAreValid([{ optionId: "x", weight: 1 }], own)).toBe(false);
  expect(votesAreValid([{ optionId: "a", weight: 1 }, { optionId: "a", weight: 1 }], own)).toBe(false);
});

test("a passed last day takes no votes", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  expect(takesVotes({ status: "open", deadline: null }, now)).toBe(true);
  expect(takesVotes({ status: "open", deadline: new Date("2026-12-30T11:00:00Z") }, now)).toBe(false);
  expect(takesVotes({ status: "closed", deadline: null }, now)).toBe(false);
});

test("the result is weighed, and a tie is a tie", () => {
  const t = tally(opts, [{ pollOptionId: "a", tokenWeight: 30 }, { pollOptionId: "b", tokenWeight: 10 }]);
  expect(t.map((o) => o.pct)).toEqual([75, 25]);
  expect(winner(t)).toBe("a");
  expect(winner(tally(opts, [{ pollOptionId: "a", tokenWeight: 1 }, { pollOptionId: "b", tokenWeight: 1 }]))).toBe("tie");
  expect(winner(tally(opts, []))).toBeNull();
});
