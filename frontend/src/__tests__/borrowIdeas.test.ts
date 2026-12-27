import { existsSync } from "node:fs";
import path from "node:path";
import { BORROW_IDEAS, FRONT, TOPICS, WAYS, borrowIdea, canCopy, cleanChange, cleanName, cleanPlace } from "@/lib/borrowIdeas";
import { CLEARED_IDEAS } from "@/lib/borrowOpen";
import { borrowWiki, originOf } from "@/lib/borrowStart";

describe("Låna en bra idé (#1032)", () => {
  it.each(BORROW_IDEAS.map((x) => [x.id, x] as const))("%s says how we know and what to know first, in both languages", (_, x) => {
    expect(existsSync(path.join(__dirname, "..", "..", "public", x.image))).toBe(true);
    // Someone else's idea always carries a source; one nobody has tried says so instead.
    if (x.level === "idea") expect(x.way).toBe("first");
    else expect(x.sources.length).toBeGreaterThan(0);
    for (const s of [...x.sources, ...(x.join ?? [])]) expect(s.url).toMatch(/^https:\/\//);
    if (x.way === "join") expect(x.join?.length).toBeGreaterThan(0);
    expect(x.tasks.length).toBeGreaterThanOrEqual(3);
    for (const l of ["sv", "en"] as const) {
      const texts = [x.title, x.what, x.place, x.when, x.thought, x.figure, x.figureText, x.from, x.keep, x.change, x.stop, x.careful, ...x.tasks.flatMap((t) => [t.title, t.how]), ...[...x.sources, ...(x.join ?? [])].map((s) => s.label)];
      for (const f of texts) if (f) expect(f[l].trim()).not.toBe("");
      expect(x.good[l].length).toBeGreaterThan(0);
    }
    for (const f of [x.good, x.how, x.travelled]) if (f) expect(f.sv).toHaveLength(f.en.length);
  });

  it("has every idea once, and something under every topic and way", () => {
    expect(new Set(BORROW_IDEAS.map((x) => x.id)).size).toBe(BORROW_IDEAS.length);
    for (const k of TOPICS) expect(BORROW_IDEAS.some((x) => x.topic === k)).toBe(true);
    for (const k of WAYS) expect(BORROW_IDEAS.some((x) => x.way === k)).toBe(true);
    for (const id of [...FRONT, ...CLEARED_IDEAS]) expect(borrowIdea(id)).not.toBeNull();
  });

  it("only lets some be copied", () => {
    expect(canCopy(borrowIdea("lekgator")!)).toBe(true);
    expect(canCopy(borrowIdea("ring-mormor")!)).toBe(true);
    expect(canCopy(borrowIdea("vanskapsbanken")!)).toBe(false);
    expect(canCopy(borrowIdea("uppslagsverket")!)).toBe(false);
  });

  it("keeps the source along, and escapes what someone wrote", () => {
    const wiki = borrowWiki(borrowIdea("laga-tillsammans")!, "sv", "<script>x</script>");
    expect(wiki).toContain("Repair Café");
    expect(wiki).not.toContain("<script>");
    expect(originOf(borrowIdea("ring-mormor")!, "sv")).toBe("Ring mormor");
  });

  it("tidies what people write", () => {
    expect(cleanPlace("  Hässelby \n  gård ")).toBe("Hässelby gård");
    expect(cleanPlace("x".repeat(200))).toHaveLength(60);
    expect(cleanChange("x".repeat(500))).toHaveLength(300);
    expect(cleanName(null)).toBe("");
  });
});
