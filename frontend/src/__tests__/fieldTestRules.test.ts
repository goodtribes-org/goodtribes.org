import {
  methodStatus,
  readTests,
  sourcesAfterTextChange,
  sourcesWithTest,
  sourcesWithoutTest,
  textHash,
  promptStatus,
  isDone,
  confirmationUndoneBy,
  type FieldTest,
} from "../lib/fieldTestRules";

const test = (text: string, outcome: FieldTest["outcome"] = "CONTRADICTS"): FieldTest => ({ outcome, method: "Fem intervjuer", at: "2026-12-21T10:00:00Z", hash: textHash(text) });

describe("fieldTestRules", () => {
  it("hashes versions, ignoring whitespace only", () => {
    expect(textHash(" a  b\n")).toBe(textHash("a b"));
    expect(textHash("a b")).not.toBe(textHash("a c"));
  });

  it("Testat holds even when the test contradicted the assumption", () => {
    expect(methodStatus("X", { status: "VET", test: test("X", "CONTRADICTS") })).toBe("tested");
  });

  it("a test of an earlier version never carries over", () => {
    expect(methodStatus("Y", { status: "ANTAR", test: test("X") })).toBe("draft");
  });

  it("a choice with content is Valt, and empty stays empty", () => {
    expect(methodStatus([3, 4], null, { chosen: true })).toBe("chosen");
    expect(methodStatus([], null, { chosen: true })).toBe("empty");
  });

  it("only Antagande, Testat and Valt count as done", () => {
    expect(["empty", "draft", "assumption", "tested", "chosen"].filter((s) => isDone(s as never))).toEqual(["assumption", "tested", "chosen"]);
  });

  it("reads and writes the test in sources without touching real sources", () => {
    const url = { url: "https://example.org" };
    const withTest = sourcesWithTest([url], test("X"));
    expect(readTests(withTest).test?.hash).toBe(textHash("X"));
    expect(sourcesWithoutTest(withTest)).toEqual([url]);
  });

  it("a text change keeps the test as the earlier version's and drops stale markers", () => {
    const sources = sourcesWithTest([{ note: "dreamGuide" }, { note: "earlierTest", ...test("W") }], test("X"));
    const after = sourcesAfterTextChange(sources, ["dreamGuide"]);
    const read = readTests(after);
    expect(read.test).toBeUndefined();
    expect(read.earlierTest?.hash).toBe(textHash("X"));
    expect(after).toHaveLength(1);
  });

  it("labels fields for the AI prompts", () => {
    expect(promptStatus("X", null)).toBe("UTKAST");
    expect(promptStatus("X", { status: "VET" })).toBe("ANTAGANDE");
    expect(promptStatus("X", { status: "VET", test: test("X", "SUPPORTS") })).toBe("TESTAT: SUPPORTS");
  });
});

describe("confirmationUndoneBy (#913)", () => {
  const text = "Unga i Storsjön saknar mötesplatser";
  const test: FieldTest = { outcome: "SUPPORTS", method: "Fem intervjuer", at: "2026-12-21", hash: textHash(text) };
  it("an Antagande or a current test is undone by a change", () => {
    expect(confirmationUndoneBy(text, "Ny text", { status: "VET" })).toBe("assumption");
    expect(confirmationUndoneBy(text, "Ny text", { status: "ANTAR", confirmedByFounder: true })).toBe("assumption");
    expect(confirmationUndoneBy(text, "Ny text", { status: "VET", test })).toBe("tested");
  });
  it("an Utkast, an empty box or an unchanged text undoes nothing", () => {
    expect(confirmationUndoneBy(text, "Ny text", { status: "ANTAR" })).toBeNull();
    expect(confirmationUndoneBy(text, "Ny text", null)).toBeNull();
    expect(confirmationUndoneBy("", "Ny text", { status: "VET" })).toBeNull();
    expect(confirmationUndoneBy(text, `  ${text} `, { status: "VET" })).toBeNull();
  });
  it("a test of an earlier version is no longer Testat, but the confirmation still counts", () => {
    const old: FieldTest = { ...test, hash: textHash("annan text") };
    expect(confirmationUndoneBy(text, "Ny text", { status: "VET", test: old })).toBe("assumption");
  });
});
