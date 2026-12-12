jest.mock("../lib/interviews", () => ({ interviewAnswers: jest.fn() }));
jest.mock("../lib/prisma", () => ({ prisma: {} }));

import { untestedAssumptions, verdictTone } from "../lib/gateEvidence";

// Bevis vid Drömgrinden (#689): how a tested assumption came out, and what's still untested.
describe("evidence at the Dröm gate", () => {
  it("colours an assumption by how the interviews came out", () => {
    expect(verdictTone([{ verdict: "CONFIRMED", count: 3 }, { verdict: "REFUTED", count: 1 }])).toBe("good");
    expect(verdictTone([{ verdict: "CONFIRMED", count: 1 }, { verdict: "REFUTED", count: 2 }])).toBe("bad");
    expect(verdictTone([{ verdict: "CONFIRMED", count: 2 }, { verdict: "REFUTED", count: 2 }])).toBe("open");
    expect(verdictTone([{ verdict: "UNCLEAR", count: 4 }])).toBe("open");
    expect(verdictTone([])).toBe("open");
  });

  it("lists the assumptions no summary verdict covers", () => {
    const assumptions = [{ key: "leanCanvas.customerSegments" }, { key: "leanCanvas.problem" }, { key: "impactModel.issue" }];
    expect(untestedAssumptions(assumptions, null)).toEqual(["leanCanvas.customerSegments", "leanCanvas.problem", "impactModel.issue"]);
    const synthesis = { learnings: [], interviewCount: 3, verdicts: [{ field: "leanCanvas.problem", verdict: "confirmed" as const, reason: "", interviewIds: [] }] };
    expect(untestedAssumptions(assumptions, synthesis)).toEqual(["leanCanvas.customerSegments", "impactModel.issue"]);
  });
});
