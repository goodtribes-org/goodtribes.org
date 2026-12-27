import { existsSync } from "node:fs";
import path from "node:path";
import { PROVEN_EXAMPLES, cleanPlace, provenExample } from "@/lib/provenExamples";
import { CLEARED_EXAMPLES } from "@/lib/provenOpen";

describe("Det fungerar redan (#1028)", () => {
  it.each(PROVEN_EXAMPLES.map((x) => [x.id, x] as const))("%s says how we know, what is hard and whom to ask, in both languages", (_, x) => {
    expect(existsSync(path.join(__dirname, "..", "..", "public", x.image))).toBe(true);
    expect(x.sources.length).toBeGreaterThan(0);
    for (const s of x.sources) expect(s.url).toMatch(/^https:\/\//);
    expect(x.tasks).toHaveLength(5);
    for (const l of ["sv", "en"] as const) {
      for (const f of [x.title, x.what, x.place, x.when, x.figure, x.figureText, x.keep, x.change, x.ask, x.first, x.stop, ...x.tasks.flatMap((t) => [t.title, t.how]), ...x.sources.map((s) => s.label)]) expect(f[l].trim()).not.toBe("");
      expect(x.hard[l].length).toBeGreaterThan(0);
    }
    expect(x.how.sv).toHaveLength(x.how.en.length);
    expect(x.hard.sv).toHaveLength(x.hard.en.length);
  });

  it("only opens examples that exist", () => {
    for (const id of CLEARED_EXAMPLES) expect(provenExample(id)).not.toBeNull();
  });

  it("tidies the place", () => {
    expect(cleanPlace("  Hässelby \n  gård ")).toBe("Hässelby gård");
    expect(cleanPlace("x".repeat(200))).toHaveLength(60);
    expect(cleanPlace(null)).toBe("");
  });
});
