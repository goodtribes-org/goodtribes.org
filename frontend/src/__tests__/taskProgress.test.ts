import { computeTaskProgress, computeTaskProgressByProject } from "../lib/taskProgress";
import { workSoFar } from "../lib/workSoFar";

describe("computeTaskProgress", () => {
  it("counts every card once, and done only in the DONE column", () => {
    expect(computeTaskProgress([])).toEqual({ total: 0, done: 0 });
    expect(computeTaskProgress([{ column: "DONE" }, { column: "TODO" }, { column: "REVIEW" }, { column: "done" }])).toEqual({ total: 4, done: 1 });
  });
});

describe("computeTaskProgressByProject", () => {
  it("groups by project and leaves out projects without work", () => {
    const result = computeTaskProgressByProject([
      { projectSlug: "alpha", column: "DONE" },
      { projectSlug: "alpha", column: "TODO" },
      { projectSlug: "beta", column: "DONE" },
    ]);
    expect(result.get("alpha")).toEqual({ total: 2, done: 1 });
    expect(result.get("beta")).toEqual({ total: 1, done: 1 });
    expect(result.has("gamma")).toBe(false);
  });

  it("adds GitHub work that isn't a card, also for a project with no cards", () => {
    const result = computeTaskProgressByProject([{ projectSlug: "alpha", column: "TODO" }], new Map([["alpha", 3], ["beta", 2]]));
    expect(result.get("alpha")).toEqual({ total: 4, done: 3 });
    expect(result.get("beta")).toEqual({ total: 2, done: 2 });
  });

  it("gives the same number done as the project page", () => {
    const cards = ["DONE", "DONE", "DOING", "BACKLOG"].map((column) => ({ projectSlug: "a", column, assigneeId: null, source: null }));
    expect(computeTaskProgressByProject(cards, new Map([["a", 5]])).get("a")?.done).toBe(workSoFar(cards, 5).done);
  });
});
