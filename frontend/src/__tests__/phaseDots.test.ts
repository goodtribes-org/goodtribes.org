import { phaseDots } from "@/lib/phaseDots";

const task = (column: string) => ({ column, done: column === "DONE" });
const many = (n: number, column: string) => Array.from({ length: n }, () => task(column));

describe("phaseDots", () => {
  it("gives one dot per task, the finished ones first", () => {
    expect(phaseDots([task("TODO"), task("DONE"), task("REVIEW")], [], 10)).toEqual({ dots: ["done", "going", "open"], shared: false });
  });
  it("shows the steps when the phase has no tasks", () => {
    expect(phaseDots([], [{ done: true }, { done: false }], 10).dots).toEqual(["done", "open"]);
  });
  it("shares dots when there are more tasks than room, never full too early", () => {
    const { dots, shared } = phaseDots([...many(39, "DONE"), task("TODO")], [], 8);
    expect(shared).toBe(true);
    expect(dots).toHaveLength(8);
    expect(dots.filter((d) => d === "done")).toHaveLength(7);
    expect(phaseDots(many(40, "DONE"), [], 8).dots.every((d) => d === "done")).toBe(true);
  });
  it("lights the first dot with the first finished task", () => {
    expect(phaseDots([task("DONE"), ...many(60, "TODO")], [], 8).dots.filter((d) => d === "done")).toHaveLength(1);
  });
});
