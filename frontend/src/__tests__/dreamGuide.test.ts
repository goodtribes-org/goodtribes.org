import { GUIDE_CANVAS_FIELD, fallbackTitle, guideCanvasValues, isVagueAnswer, parseGuideInput } from "../lib/dreamGuide";
import { LEAN_CANVAS_FIELDS } from "../app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";

describe("parseGuideInput", () => {
  it("keeps the open micro task unless the founder unticked it (beslut 8)", () => {
    expect(parseGuideInput({}).microTask).toBe(true);
    expect(parseGuideInput({ microTask: true }).microTask).toBe(true);
    expect(parseGuideInput({ microTask: false }).microTask).toBe(false);
  });

  it("keeps the founder's name trimmed, collapsed and capped, or leaves it out (#269)", () => {
    expect(parseGuideInput({ founderName: "  Anna   Lind " }).founderName).toBe("Anna Lind");
    expect(parseGuideInput({ founderName: "   " }).founderName).toBeUndefined();
    expect(parseGuideInput({ founderName: 42 }).founderName).toBeUndefined();
    expect(parseGuideInput({ founderName: "x".repeat(200) }).founderName).toHaveLength(60);
  });

  it("keeps only known areas, trims, and drops answers marked unknown", () => {
    const input = parseGuideInput({
      answers: { dream: "  En dröm  ", problem: "Ett problem", hacked: "x" },
      followUps: { dream: { question: "Vem?", answer: "Äldre" }, problem: { question: "Q", answer: "" } },
      unknown: ["problem", "bogus", "problem"],
      conditions: { time: "mid", team: "SMALL", ambition: "ROCKET" },
      name: " Datorfaddrar ",
      withAi: false,
    });
    expect(input.answers).toEqual({ dream: "En dröm" });
    expect(input.followUps).toEqual({ dream: { question: "Vem?", answer: "Äldre" } });
    expect(input.unknown).toEqual(["problem"]);
    expect(input.conditions).toEqual({ time: "mid", team: "SMALL", ambition: undefined });
    expect(input.name).toBe("Datorfaddrar");
    expect(input.withAi).toBe(false);
  });

  it("survives garbage from localStorage", () => {
    const input = parseGuideInput("not an object");
    expect(input.answers).toEqual({});
    expect(input.unknown).toEqual([]);
    expect(input.withAi).toBe(true);
  });

  it("caps answer length", () => {
    expect(parseGuideInput({ answers: { dream: "a".repeat(5000) } }).answers.dream).toHaveLength(2000);
  });
});

describe("fallbackTitle", () => {
  it("uses the name when given", () => {
    expect(fallbackTitle(parseGuideInput({ answers: { dream: "Något" }, name: "Mitt namn" }))).toBe("Mitt namn");
  });

  it("keeps a short dream whole", () => {
    expect(fallbackTitle(parseGuideInput({ answers: { dream: "Att alla barn i Gottsunda ska få läxhjälp." } }))).toBe("Att alla barn i Gottsunda ska få läxhjälp");
  });

  it("falls back to a word boundary, also for one long word", () => {
    const t1 = fallbackTitle(parseGuideInput({ answers: { dream: "Att alla barn i hela Gottsunda och Valsätra ska få gratis läxhjälp varje vardag efter skolan" } }));
    expect(t1).toBe("Att alla barn i hela Gottsunda och Valsätra ska få gratis läxhjälp");
    expect(fallbackTitle(parseGuideInput({ answers: { dream: "a".repeat(200) } })).length).toBe(70);
  });

  it("cuts a long dream where a clause ends and drops trailing punctuation", () => {
    expect(fallbackTitle(parseGuideInput({ answers: { dream: "Att äldre i Hässelby ska ha någon att promenera med varje vecka, så att ingen är ensam" } }))).toBe(
      "Att äldre i Hässelby ska ha någon att promenera med varje vecka",
    );
    const title = fallbackTitle(
      parseGuideInput({ answers: { dream: "Att inga äldre i Gottsunda ska känna sig utanför för att de inte kan använda datorn." } }),
    );
    expect(title).toBe("Att inga äldre i Gottsunda ska känna sig utanför");
  });
});

describe("isVagueAnswer", () => {
  it("flags short and sweeping answers, not empty or concrete ones", () => {
    expect(isVagueAnswer("")).toBe(false);
    expect(isVagueAnswer("Hjälpa folk")).toBe(true);
    expect(isVagueAnswer("Att alla ska få det bättre i hela världen genom teknik och omtanke")).toBe(true);
    expect(isVagueAnswer("Äldre i Gottsunda. Bostadsbolaget kan stödja. Pensionerade IT-folk som faddrar.")).toBe(false);
    expect(isVagueAnswer("Min granne på 82 kan inte boka vårdtid längre sedan allt blev digitalt")).toBe(false);
  });

  it("doesn't flag a long, concrete answer just because it says folk or många", () => {
    expect(isVagueAnswer("Jag har jobbat som undersköterska i 25 år och sett hur mycket en enkel promenad betyder. Jag känner folk i Hembygdsföreningen och kyrkan i Hässelby.")).toBe(false);
    expect(isVagueAnswer("Volontärer får en fast promenadvän som de träffar samma dag varje vecka. I dag finns bara kommunens träffpunkt som många inte orkar ta sig till.")).toBe(false);
  });
});

describe("guideCanvasValues (L2, #760)", () => {
  const base = { answers: {}, followUps: {}, unknown: [] } as Parameters<typeof guideCanvasValues>[0];

  it("maps only to live canvas blocks", () => {
    for (const field of Object.values(GUIDE_CANVAS_FIELD)) expect(LEAN_CANVAS_FIELDS).toContain(field);
  });

  it("keeps the person's words exactly, one box per answer", () => {
    expect(
      guideCanvasValues({
        ...base,
        answers: { dream: "  Fler barn odlar på skolgården ", problem: "Ingen plats", why_you: "Jag är lärare", idea: "Pallkragar", people: "Elever i årskurs 4" },
      }),
    ).toEqual({ purpose: "Fler barn odlar på skolgården", jobsToBeDone: "Ingen plats", solution: "Pallkragar", customerSegments: "Elever i årskurs 4" });
  });

  it("adds the follow-up answer to its box", () => {
    expect(guideCanvasValues({ ...base, answers: { people: "Skolan" }, followUps: { people: { question: "Vilka?", answer: "Elever och lärare i Rinkeby" } } })).toEqual({
      customerSegments: "Skolan\n\nElever och lärare i Rinkeby",
    });
  });

  it("leaves a box empty for Vet inte än, and for an empty answer", () => {
    expect(guideCanvasValues({ ...base, answers: { dream: "En dröm", idea: "Något" }, unknown: ["idea"] })).toEqual({ purpose: "En dröm" });
    expect(guideCanvasValues({ ...base, answers: { dream: "   " } })).toEqual({});
  });
});
