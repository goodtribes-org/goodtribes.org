import { prefillBlocker, shouldPrefillUppstart, uppstartSectionsAtGate, UPPSTART_PREFILL_SECTIONS, UPPSTART_SECTION_KEYS as UPPSTART_SECTIONS } from "@/lib/uppstartPrefillRules";

// #723: AI fills Idé and Uppstart straight from the dream.
describe("shouldPrefillUppstart", () => {
  const base = { ideaMode: "AGENT", retry: false, phase: "IDEA", uppstartMode: "AGENT", uppstartFillExists: false };

  it("starts after the first full Idé fill in AGENT mode", () => {
    expect(shouldPrefillUppstart(base)).toBe(true);
    expect(shouldPrefillUppstart({ ...base, phase: "SPRINT" })).toBe(true);
  });

  it("not for a retry of one section", () => {
    expect(shouldPrefillUppstart({ ...base, retry: true })).toBe(false);
  });

  it("not when the AI only suggests, or is off, in either phase", () => {
    expect(shouldPrefillUppstart({ ...base, ideaMode: "ASSIST" })).toBe(false);
    expect(shouldPrefillUppstart({ ...base, uppstartMode: "ASSIST" })).toBe(false);
    expect(shouldPrefillUppstart({ ...base, uppstartMode: "MANUAL" })).toBe(false);
  });

  it("not once the project has left Idé, or Uppstart has been filled before", () => {
    expect(shouldPrefillUppstart({ ...base, phase: "PILOT" })).toBe(false);
    expect(shouldPrefillUppstart({ ...base, uppstartFillExists: true })).toBe(false);
  });
});

describe("prefillBlocker says why (#725)", () => {
  const base = { ideaMode: "AGENT", retry: false, phase: "IDEA", uppstartMode: "AGENT", uppstartFillExists: false };
  it("one reason per rule, null when it should start", () => {
    expect(prefillBlocker(base)).toBeNull();
    expect(prefillBlocker({ ...base, retry: true })).toBe("retry");
    expect(prefillBlocker({ ...base, phase: "PILOT" })).toBe("phase");
    expect(prefillBlocker({ ...base, ideaMode: "MANUAL" })).toBe("idea_mode");
    expect(prefillBlocker({ ...base, uppstartMode: "ASSIST" })).toBe("uppstart_mode");
    expect(prefillBlocker({ ...base, uppstartFillExists: true })).toBe("already_filled");
  });
});

describe("the prefill and the gate", () => {
  it("the prefill leaves the tasks for the gate", () => {
    expect(UPPSTART_PREFILL_SECTIONS).not.toContain("tasks");
    for (const s of UPPSTART_PREFILL_SECTIONS) expect(UPPSTART_SECTIONS).toContain(s);
  });

  it("the gate runs what isn't done, and always the tasks", () => {
    expect(uppstartSectionsAtGate({})).toEqual([...UPPSTART_SECTIONS]);
    expect(uppstartSectionsAtGate({ valueProposition: "done", mvp: "done", impactModel: "done", plan: "done" })).toEqual(["tasks"]);
    expect(uppstartSectionsAtGate({ valueProposition: "done", mvp: "failed", impactModel: "done", plan: "running", tasks: "done" })).toEqual(["mvp", "tasks", "plan"]);
  });
});
