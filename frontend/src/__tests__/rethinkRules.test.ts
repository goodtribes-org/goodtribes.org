import { bigChange, firstTries, followUps, mayRead, payKeyFor, rethinkShares } from "@/lib/rethinkRules";

test("half to the insight, half to the texts, and everything to one who did both", () => {
  expect(rethinkShares({ tokens: 20, insightById: "a", writtenById: "l" })).toEqual([{ userId: "a", tokens: 10, part: "insight" }, { userId: "l", tokens: 10, part: "texts" }]);
  expect(rethinkShares({ tokens: 20, insightById: "l", writtenById: "l" })).toEqual([{ userId: "l", tokens: 20, part: "both" }]);
  expect(rethinkShares({ tokens: 0, insightById: "a", writtenById: "l" })).toEqual([]);
});

test("the month is Swedish time", () => {
  expect(payKeyFor("IDEA", new Date("2026-12-31T22:59:00Z"))).toBe("IDEA:2026-12");
  expect(payKeyFor("IDEA", new Date("2026-12-31T23:01:00Z"))).toBe("IDEA:2027-01");
});

test("nobody reads their own, and only once", () => {
  const r = { tokens: 20, readAt: null, insightById: "a", writtenById: "l" };
  expect(mayRead(r, "s", true)).toBe(true);
  for (const who of ["a", "l"]) expect(mayRead(r, who, true)).toBe(false);
  expect(mayRead(r, "s", false)).toBe(false);
  expect(mayRead({ ...r, readAt: new Date() }, "s", true)).toBe(false);
  expect(mayRead({ ...r, tokens: 0 }, "s", true)).toBe(false);
});

test("asks about at most three texts that build on the change, never an empty or changed one", () => {
  const values = { "leanCanvas.solution": "x", "leanCanvas.uniqueValueProposition": "x", "valueProposition.vpProducts": " ", "impactModel.activities": "x", "leanCanvas.costStructure": "x", "leanCanvas.channels": "x" };
  expect(followUps(["leanCanvas.solution"], values).map((f) => f.field)).toEqual(["leanCanvas.uniqueValueProposition", "impactModel.activities", "leanCanvas.costStructure"]);
  expect(followUps(["leanCanvas.solution", "leanCanvas.costStructure"], values).map((f) => f.field)).toEqual(["leanCanvas.uniqueValueProposition", "impactModel.activities"]);
  expect(followUps(["leanCanvas.customerSegments"], { "leanCanvas.channels": "x" })).toEqual([{ field: "leanCanvas.channels", because: "leanCanvas.customerSegments" }]);
});

test("a new thought is a big change; polish, spelling and more detail are not", () => {
  const old = "En app där eleverna röstar på veckans mat";
  expect(bigChange(old, "Två klasser provar att äta en timme senare")).toBe(true);
  expect(bigChange(old, "En app där eleverna röstar på veckans lunch")).toBe(false);
  expect(bigChange(old, `${old}, och köket ser svaren varje fredag`)).toBe(false);
  expect(bigChange("", "Två klasser provar")).toBe(false);
  expect(bigChange(old, null)).toBe(false);
});

test("two ways to try, whatever changed", () => {
  expect(firstTries(["leanCanvas.solution", "leanCanvas.keyMetrics", "leanCanvas.costStructure"])).toEqual(["small", "measure"]);
  expect(firstTries(["impactModel.issue"])).toEqual(["ask", "small"]);
});
