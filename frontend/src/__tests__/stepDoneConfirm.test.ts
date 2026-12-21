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

describe("Klar, after Codex a5b6dd08", () => {
  const kanbanMove = readFileSync(join(__dirname, "../lib/kanbanMove.ts"), "utf8");

  it("checks each card as the lead saw it right before it moves", () => {
    const loop = actions.slice(actions.indexOf("for (const card of toMove)"));
    const check = loop.indexOf("if (entriesById(fresh.signature).get(card.id) !== seen.get(card.id))");
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(loop.indexOf("await moveKanbanCard(card.id"));
  });

  it("signs the title the lead read", () => {
    expect(actions).toMatch(/const entries = rows\.map\(\(\{ c, outcome, payouts \}\) => \[c\.id, c\.title,/);
  });

  it("only notifies people about their tokens, never an agent", () => {
    expect(kanbanMove).toMatch(/payees\.filter\(\(p\) => !isAgentEmail\(payeeEmails\.get\(p\.userId\)\)\)/);
  });
});
