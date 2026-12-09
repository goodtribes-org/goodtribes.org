import { countByField, forEntity, groupByPhase } from "@/lib/pendingWorkRules";

// Det som väntar per fas (#597).

describe("countByField", () => {
  it("counts proposals and open threads per field, the oldest first", () => {
    const m = countByField(
      [{ id: "r1", field: "leanCanvas.solution" }, { id: "r2", field: "leanCanvas.solution" }],
      [{ id: "c1", field: "leanCanvas.solution" }, { id: "c2", field: "launchPlan.positioning" }],
    );
    expect(m.get("leanCanvas.solution")).toEqual({ proposals: 2, comments: 1, firstProposalId: "r1", firstThreadId: "c1" });
    expect(m.get("launchPlan.positioning")).toEqual({ proposals: 0, comments: 1, firstProposalId: null, firstThreadId: "c2" });
  });

  it("leaves out fields the registry doesn't know", () => {
    expect(countByField([{ id: "r1", field: "leanCanvas.nope" }, { id: "r2", field: "secret.x" }], []).size).toBe(0);
  });
});

describe("groupByPhase", () => {
  it("puts the project's own texts first, then the phases in the journey's order", () => {
    const m = countByField(
      [{ id: "r1", field: "scalingPlan.goals" }, { id: "r2", field: "project.summary" }, { id: "r3", field: "valueProposition.vpGains" }],
      [{ id: "c1", field: "leanCanvas.solution" }, { id: "c2", field: "impactModel.activities" }],
    );
    const g = groupByPhase(m);
    expect(g.map((x) => x.phase)).toEqual([null, "IDEA", "PILOT", "SCALE"]);
    const pilot = g.find((x) => x.phase === "PILOT")!;
    expect(pilot.documents.map((d) => d.entity)).toEqual(["valueProposition", "impactModel"]);
    expect([pilot.proposals, pilot.comments]).toEqual([1, 1]);
  });

  it("sums a document's fields", () => {
    const m = countByField([{ id: "r1", field: "leanCanvas.solution" }, { id: "r2", field: "leanCanvas.purpose" }], [{ id: "c1", field: "leanCanvas.purpose" }]);
    expect(groupByPhase(m)[0].documents[0]).toEqual({ entity: "leanCanvas", proposals: 2, comments: 1, firstProposalId: "r1", firstThreadId: "c1" });
  });

  it("is empty when nothing waits", () => {
    expect(groupByPhase(new Map())).toEqual([]);
  });
});

it("forEntity keeps one document's fields", () => {
  const m = countByField([{ id: "r1", field: "leanCanvas.solution" }, { id: "r2", field: "launchPlan.positioning" }], []);
  expect([...forEntity(m, "leanCanvas").keys()]).toEqual(["leanCanvas.solution"]);
});
