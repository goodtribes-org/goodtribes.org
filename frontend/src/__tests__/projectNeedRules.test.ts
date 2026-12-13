import { diffSkills, NEED_NOTE_MAX, parseNeed, parseNeedFilter } from "../lib/projectNeedRules";

describe("parseNeed (#708)", () => {
  it("keeps known values and a trimmed note", () => {
    expect(parseNeed({ form: "COCREATOR", duration: "WEEKS", note: "  Någon som  kan Figma " })).toEqual({ form: "COCREATOR", duration: "WEEKS", note: "Någon som kan Figma" });
  });
  it("turns unknown values and an empty note into null", () => {
    expect(parseNeed({ form: "BOSS", duration: 3, note: "   " })).toEqual({ form: null, duration: null, note: null });
    expect(parseNeed({})).toEqual({ form: null, duration: null, note: null });
  });
  it("cuts a long note", () => {
    expect(parseNeed({ note: "x".repeat(500) }).note).toHaveLength(NEED_NOTE_MAX);
  });
});

describe("diffSkills (#708)", () => {
  it("adds and removes only what changed", () => {
    expect(diffSkills(["a", "b", "c"], ["b", "c", "d", "d"])).toEqual({ add: ["d"], remove: ["a"] });
  });
  it("does nothing when the list is the same", () => {
    expect(diffSkills(["a", "b"], ["b", "a"])).toEqual({ add: [], remove: [] });
  });
});

describe("parseNeedFilter (#708)", () => {
  it("accepts any or a known form, nothing else", () => {
    expect(parseNeedFilter("any")).toBe("any");
    expect(parseNeedFilter("TASK")).toBe("TASK");
    expect(parseNeedFilter("task")).toBeUndefined();
    expect(parseNeedFilter(undefined)).toBeUndefined();
  });
});
