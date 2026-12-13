import { matchReason, pickWeeklyTasks, type MatchReason } from "../lib/taskMatchRules";

const me = { skillIds: new Set(["s-edu"]), interests: [4, 13] };

describe("matchReason (#709)", () => {
  it("names a sought skill the person has marked first", () => {
    expect(matchReason(me, { neededSkills: [{ id: "s-web", name: "Webb" }, { id: "s-edu", name: "Utbildning" }], sdgGoals: [4] })).toEqual({ kind: "skill", skill: "Utbildning" });
  });
  it("falls back to a shared global goal", () => {
    expect(matchReason(me, { neededSkills: [{ id: "s-web", name: "Webb" }], sdgGoals: [1, 13] })).toEqual({ kind: "sdg", goal: 13 });
  });
  it("gives no reason when nothing matches", () => {
    expect(matchReason(me, { neededSkills: [], sdgGoals: [1] })).toBeNull();
    expect(matchReason({ skillIds: new Set(), interests: [] }, { neededSkills: [{ id: "s-edu", name: "Utbildning" }], sdgGoals: [4] })).toBeNull();
  });
});

describe("pickWeeklyTasks (#709)", () => {
  const skill: MatchReason = { kind: "skill", skill: "Utbildning" };
  const sdg: MatchReason = { kind: "sdg", goal: 4 };
  it("keeps fitting tasks, skills first, one per project, at most three", () => {
    const picked = pickWeeklyTasks([
      { id: "1", projectSlug: "a", reason: sdg },
      { id: "2", projectSlug: "b", reason: null },
      { id: "3", projectSlug: "c", reason: skill },
      { id: "4", projectSlug: "c", reason: skill },
      { id: "5", projectSlug: "d", reason: sdg },
      { id: "6", projectSlug: "e", reason: sdg },
    ]);
    expect(picked.map((t) => t.id)).toEqual(["3", "1", "5"]);
  });
});
