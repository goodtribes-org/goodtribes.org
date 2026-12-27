import { pickTasks } from "@/components/ny-startsida/pickTasks";
import { stepsAlong, type Curve } from "@/components/ny-startsida/trailSteps";

const task = (id: string, time: "MIN15" | "MIN30" | "HOUR1" | null, slug: string) => ({ id, time, project: { slug } });

describe("the start page's tasks (#1018)", () => {
  it("shows the shortest from each project before a second one from the same", () => {
    const found = [task("a1", "MIN15", "a"), task("a2", "MIN15", "a"), task("a3", "MIN30", "a"), task("b1", "HOUR1", "b"), task("c1", null, "c")];
    expect(pickTasks(found, 3).map((t) => t.id)).toEqual(["a1", "b1", "c1"]);
  });
  it("fills up from the same project when there are no others, shortest first and never twice", () => {
    const found = [task("a3", "HOUR1", "a"), task("a1", "MIN15", "a"), task("a1", "MIN15", "a"), task("a2", "MIN30", "a")];
    expect(pickTasks(found, 3).map((t) => t.id)).toEqual(["a1", "a2", "a3"]);
    expect(pickTasks([], 3)).toEqual([]);
  });
});

describe("the footprints (#1018)", () => {
  const straight: Curve = [[0, 0], [100, 0], [200, 0], [300, 0]];
  const at = (s: string) => s.match(/translate\((\S+) (\S+)\)/)!.slice(1).map(Number);

  it("puts left and right in turn, one stride apart", () => {
    const steps = stepsAlong(straight, { walker: 0, walkers: 1, scale: 1 });
    expect(steps.length).toBeGreaterThan(8);
    expect(steps.map((s) => s.includes("scale(-1.00")).slice(0, 4)).toEqual([true, false, true, false]);
    expect(Math.abs(at(steps[2])[0] - at(steps[1])[0] - 27)).toBeLessThan(3);
  });
  it("lets several people walk beside each other, spread evenly around the line", () => {
    const rows = [0, 1, 2, 3].map((walker) => at(stepsAlong(straight, { walker, walkers: 4, scale: 1 })[0])[1]);
    expect(new Set(rows).size).toBe(4);
    expect(rows[0] + rows[3]).toBeCloseTo(0);
    expect(rows[1] + rows[2]).toBeCloseTo(0);
  });
});
