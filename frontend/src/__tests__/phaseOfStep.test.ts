import { DISPLAY_PHASES, getChecklistForPhase, phaseOfStep } from "@/lib/projectPhase";

// Cards made from a step's card list get the step's own phase (#852
// follow-up): from Uppstart to Impact they used to be saved as Dröm.
describe("phaseOfStep", () => {
  it("finds every step's own phase", () => {
    for (const p of DISPLAY_PHASES) {
      for (const item of getChecklistForPhase(p.value)) expect(phaseOfStep(item.key)).toBe(p.value);
    }
  });

  it("relies on step keys being unique across the phases", () => {
    const keys = DISPLAY_PHASES.flatMap((p) => getChecklistForPhase(p.value).map((i) => i.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("knows the moved Uppstart steps and nothing it shouldn't", () => {
    expect(phaseOfStep("value_proposition_created")).toBe("PILOT");
    expect(phaseOfStep("gate")).toBeNull();
    expect(phaseOfStep(null)).toBeNull();
  });
});
