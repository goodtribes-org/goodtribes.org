import { chosen, hasWayIn, needsOf, parseGoal, parseNeedChoice, parsePhase, parseSort, shownNeed, sorted, usefulChoices, type DreamRow } from "../lib/dreamListRules";

const row = (id: string, x: Partial<DreamRow> = {}): DreamRow => ({ kind: "project", id, title: id, created: 0, updated: 0, phase: "IDEA", archived: false, tasks: 0, seeksDriver: false, open: false, skills: 0, forms: [], results: 0, people: 1, sdgGoals: [], ...x });
const ids = (rows: DreamRow[]) => rows.map((r) => r.id);

describe("dreamListRules (#1117)", () => {
  const all = [
    row("quiet", { phase: "PILOT", created: 9 }),
    row("new", { created: 8 }),
    row("open", { open: true }),
    row("skills", { skills: 2, forms: ["ADVICE"], sdgGoals: [4] }),
    row("driver", { seeksDriver: true }),
    row("tasks", { tasks: 3, skills: 1, results: 2, phase: "SCALE", sdgGoals: [4, 1] }),
    row("done", { archived: true, tasks: 1, results: 1, created: 10 }),
    row("gift", { kind: "given", open: true, seeksDriver: true, created: 1 }),
  ];

  it("puts those that need something now first and the finished last", () => {
    expect(ids(sorted(all, "need", "sv"))).toEqual(["tasks", "gift", "driver", "skills", "open", "new", "quiet", "done"]);
    expect(ids(sorted(all, "far", "sv"))[0]).toBe("tasks");
    expect(ids(sorted([row("ö"), row("z"), row("å")], "alpha", "sv"))).toEqual(["z", "å", "ö"]);
  });

  it("says only what is true, and what was asked for when something was", () => {
    expect(needsOf(all[6])).toEqual(["results"]);
    expect(needsOf(all[0])).toEqual(["none"]);
    expect(shownNeed(all[5])).toBe("tasks");
    expect(shownNeed(all[5], "any")).toBe("skills");
    expect(shownNeed(all[5], "driver")).toBe("tasks");
  });

  it("offers to join only where there is a way in", () => {
    expect(ids(all.filter(hasWayIn))).toEqual(["open", "skills", "driver", "tasks"]);
  });

  it("chooses on need, phase and goal, also with the older addresses", () => {
    expect(ids(chosen(all, { behov: "driver" }))).toEqual(["driver", "gift"]);
    expect(ids(chosen(all, { behov: "ADVICE" }))).toEqual(["skills"]);
    expect(ids(chosen([row("a", { phase: "SPRINT" }), row("b", { phase: "PILOT" })], { phase: "IDEA" }))).toEqual(["a"]);
    expect(ids(chosen(all, { sdg: 1 }))).toEqual(["tasks"]);
  });

  it("shows only choices that lead somewhere", () => {
    expect(usefulChoices([all[3]])).toEqual({ needs: ["any"], phases: ["IDEA"], goals: [4] });
  });

  it("reads the address value by value", () => {
    expect([parseNeedChoice("tasks"), parseNeedChoice("x"), parsePhase("SPRINT"), parsePhase("X"), parseSort("zzz"), parseGoal("17"), parseGoal("18"), parseGoal(["4"])]).toEqual(["tasks", undefined, "IDEA", undefined, "need", 17, undefined, undefined]);
  });
});
