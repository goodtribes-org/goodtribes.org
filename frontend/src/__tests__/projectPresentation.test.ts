import { buildSlides, slideText, type PresentationLabels } from "@/lib/projectPresentation";

const L: PresentationLabels = {
  why: "Varför", whoFor: "För", solution: "Det vi gör", impactModel: "Impactmodell",
  impactChain: { issue: "Problemet", activities: "Vi gör", shortTerm: "Snart", longTerm: "På sikt", impact: "Impact" },
  verified: "Verifierad impact", verifiedTitle: "Det vi har åstadkommit", cumulative: "totalt sedan start",
  join: "Var med", joinTitle: "Vi söker dig", skills: "Kompetenser", firstTasks: "Första uppgift",
};
const base = {
  title: "Infos", summary: null, description: null, phaseKicker: "Fas: Etablera", canvas: null, impactModel: null,
  delivered: [], skills: [], firstTasks: [], url: "goodtribes.org/sv/projects/infos",
};

describe("buildSlides", () => {
  it("only has the title and join slides when the project has nothing else", () => {
    expect(buildSlides(base, L).map((s) => s.key)).toEqual(["title", "join"]);
  });

  it("leaves out empty parts and keeps the order", () => {
    const slides = buildSlides({
      ...base,
      description: "<p>Datorer till <b>familjer</b></p>",
      canvas: { purpose: "Alla barn ska kunna göra läxorna", solution: "Vi installerar om datorer", impact: "Fler klarar skolan" },
      impactModel: { issue: "Ingen dator hemma", activities: null },
      delivered: [{ value: "minst 25 000", text: "datorer", cumulative: true }],
      skills: ["Linux"], firstTasks: ["Hämta datorer"],
    }, L);
    expect(slides.map((s) => s.key)).toEqual(["title", "why", "solution", "impactModel", "verified", "join"]);
    expect(slides[0]).toMatchObject({ kicker: "Fas: Etablera", body: "Datorer till familjer" });
    expect(slides[3].steps?.map((s) => s.label)).toEqual(["Problemet", "Impact"]);
    expect(slides[4].figures?.[0]).toEqual({ value: "minst 25 000", text: "datorer", note: "totalt sedan start" });
    expect(slides[5].list).toEqual(["Kompetenser: Linux", "Första uppgift: Hämta datorer"]);
  });

  it("needs two steps for an impact model slide", () => {
    const slides = buildSlides({ ...base, impactModel: { issue: "Ingen dator hemma" } }, L);
    expect(slides.some((s) => s.key === "impactModel")).toBe(false);
  });
});

describe("slideText", () => {
  it("strips html and shortens long text", () => {
    expect(slideText("<p>Hej</p>")).toBe("Hej");
    expect(slideText("   ")).toBeNull();
    expect(slideText("a".repeat(400), 10)).toBe(`${"a".repeat(9)}…`);
  });
});
