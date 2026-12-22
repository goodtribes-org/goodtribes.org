import { workSoFar } from "../lib/workSoFar";

const row = (column: string, source: string | null = null, assigneeId: string | null = null, count?: number) => ({ column, source, assigneeId, count });

describe("workSoFar", () => {
  it("counts GitHub work as done and in progress", () => {
    expect(workSoFar([row("DONE"), row("DONE", "github"), row("REVIEW", "github"), row("DOING")])).toEqual({ done: 2, doing: 2, free: 0 });
  });
  it("only counts as free what can be taken on the site", () => {
    expect(workSoFar([row("TODO"), row("TODO", "github"), row("TODO", null, "u1"), row("BACKLOG")])).toEqual({ done: 0, doing: 0, free: 1 });
  });
  it("gives the same answer for grouped rows as for single cards", () => {
    expect(workSoFar([row("DONE", "github", null, 227), row("DONE", null, "u1", 62)])).toEqual({ done: 289, doing: 0, free: 0 });
  });
});
