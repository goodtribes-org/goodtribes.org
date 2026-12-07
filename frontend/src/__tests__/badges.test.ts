import { buildBadges, countPhasesPassed } from "@/lib/badgeRules";

describe("märken på profilen (#536)", () => {
  it("counts a phase only where the person worked in it and the team went on", () => {
    const passed = countPhasesPassed(
      [
        { projectSlug: "a", phase: "IDEA" },
        { projectSlug: "a", phase: "IDEA" },
        { projectSlug: "b", phase: "SPRINT" },
        { projectSlug: "c", phase: "IDEA" },
        { projectSlug: "a", phase: "PILOT" },
      ],
      [
        { projectSlug: "a", fromPhase: "IDEA" },
        { projectSlug: "b", fromPhase: "IDEA" },
        { projectSlug: "a", fromPhase: "PILOT" },
      ],
    );
    expect([...passed.entries()]).toEqual([["IDEA", 2], ["PILOT", 1]]);
  });

  it("shows only badges someone has, in a fixed order, with no levels", () => {
    expect(
      buildBadges({
        phasesPassed: new Map([["PILOT", 1], ["IDEA", 2]]),
        projects: [{ role: "FOUNDER", tasksDone: 7 }, { role: "MEMBER", tasksDone: 3 }, { role: null, tasksDone: 2 }],
        thanks: 5,
      }),
    ).toEqual([
      { kind: "phase", phase: "IDEA", projects: 2 },
      { kind: "phase", phase: "PILOT", projects: 1 },
      { kind: "othersTasks", count: 5 },
      { kind: "thanks", count: 5 },
    ]);
    expect(buildBadges({ phasesPassed: new Map(), projects: [{ role: "FOUNDER", tasksDone: 4 }], thanks: 0 })).toEqual([]);
  });
});
