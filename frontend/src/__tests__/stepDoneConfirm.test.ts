import { readFileSync } from "fs";
import { join } from "path";

// "Klar" approves exactly what the lead saw (Codex, 1e30ee99): the preview is
// worked out again at the confirmation and must match, or nothing happens.
const actions = readFileSync(join(__dirname, "../app/[locale]/projects/[slug]/(workspace)/ide/actions.ts"), "utf8");

describe("Klar", () => {
  it("refuses a confirmation whose preview changed, before writing anything", () => {
    const set = actions.slice(actions.indexOf("export async function setStepDone"));
    const check = set.indexOf("if (now.signature !== signature) return { changed: now };");
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(set.indexOf("await markChecklistDone("));
  });

  it("moves only cards the preview said would move", () => {
    expect(actions).toMatch(/toMove = now\.cards\.filter\(\(c\) => c\.outcome === "done" \|\| c\.outcome === "review"\)/);
  });

  it("signs everything that changes the outcome or who gets paid", () => {
    expect(actions).toMatch(/c\.assigneeId, c\.createdById, cardWorth\(c\), payouts\.map/);
    expect(actions).toMatch(/c\.subtasks\.map\(\(st\) => \[st\.id, st\.done, st\.completedById\]\)/);
  });
});
