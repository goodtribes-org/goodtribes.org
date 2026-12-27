import { pickTasks } from "@/components/ny-startsida/pickTasks";
import { showsAt, stepsAlong, type Curve } from "@/components/ny-startsida/trailSteps";
import { REGION_KEYS, regionOf } from "@/components/ny-startsida/worldPlaces";
import { albumWith } from "@/components/ny-startsida/album";
import sv from "../../messages/sv.json";
import en from "../../messages/en.json";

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
  it("shows the steps in the order they're walked, and the last ones before the page ends", () => {
    const at = (y: number) => Number(showsAt(`translate(5 ${y}) rotate(0)`, 1000, 500).match(/cover (\S+)%/)![1]);
    expect(at(100)).toBeLessThan(at(600));
    // The drawing's own end has come up in the window at 1000 / 1500 of the way.
    expect(at(1000)).toBeLessThan((1000 / 1500) * 100);
    expect(at(-50)).toBeGreaterThanOrEqual(1);
  });
});

describe("the map (#1020)", () => {
  it("lights the part of the world a known country is in, and nothing for an unknown one", () => {
    expect(regionOf("Sverige")).toBe("europe");
    expect(regionOf("kenya")).toBe("africa");
    expect(regionOf("Atlantis")).toBeNull();
    expect(regionOf(null)).toBeNull();
  });
  it("has a name for every place in both languages", () => {
    for (const m of [sv, en]) expect(Object.keys(m.NewHomePage.world.regions).sort()).toEqual([...REGION_KEYS].sort());
  });
});

describe("the photo album (#1020)", () => {
  it("has the real photo only when there is one, and words for every photo", () => {
    expect(albumWith(null).some((s) => s.id === "real")).toBe(false);
    const album = albumWith({ image: "/x.webp", href: "/projects/x" });
    expect(album[3]).toMatchObject({ id: "real", href: "/projects/x" });
    for (const m of [sv, en]) for (const { id } of album) expect(m.NewHomePage.album[id].title).toBeTruthy();
  });
});
