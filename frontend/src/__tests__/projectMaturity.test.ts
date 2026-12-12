jest.mock("../lib/prisma", () => ({ prisma: {} }));

import { maturityBreakdown, maturityScore } from "../lib/projectMaturity";

// The maturity score measures what a project does, never how many people it
// has (beslut 6, #659).
describe("maturity score", () => {
  const full = { doneTaskCount: 15, completedMilestoneCount: 3, totalTokens: 150, fundingTotal: 1, impactCount: 1, contentPosts: 5 };

  it("reaches 100 without counting members", () => {
    const b = maturityBreakdown(full);
    expect(b).not.toHaveProperty("members");
    expect(maturityScore(b)).toBe(100);
  });

  it("caps each part", () => {
    const b = maturityBreakdown({ ...full, doneTaskCount: 100, completedMilestoneCount: 10 });
    expect(b.tasks).toBe(30);
    expect(b.milestones).toBe(25);
    expect(b.impact).toBe(15);
  });

  it("is 0 for a project that has done nothing yet", () => {
    expect(maturityScore(maturityBreakdown({ doneTaskCount: 0, completedMilestoneCount: 0, totalTokens: 0, fundingTotal: 0, impactCount: 0, contentPosts: 0 }))).toBe(0);
  });
});
