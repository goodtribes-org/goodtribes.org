import { readFileSync } from "fs";
import path from "path";

// Plattformens AI-förslag i samma flöde (#596): GoodTribes' own suggestions
// are proposed changes by an agent. They are never written into the
// document until a person accepts them, and they never pay anyone (#526).

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const between = (src: string, from: string, to: string) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from)) : undefined);

describe("agent suggestions (#596)", () => {
  it("a new suggestion is a proposed change by the task's agent, and never touches the document", () => {
    const body = between(read("lib/aiSuggestions.ts"), "export async function createAiSuggestion", "export type PendingSuggestion");
    expect(body).toMatch(/getAgentUser\(AI_TASKS\[task\]\.agentRole/);
    expect(body).toMatch(/projectRevision\.create\(\{ data: \{ projectId, authorId: agent\.id/);
    expect(body).not.toMatch(/leanCanvas|valueProposition\.|impactModel\.|writeProposableField|recordAiWrite|kanbanCard/);
  });

  it("deciding an agent's proposal never pays anyone", () => {
    for (const f of ["lib/agentRevisions.ts", "lib/aiSuggestions.ts", "lib/actions/aiSuggestions.ts"]) {
      expect([f, /awardTokens|mintCardCompletion|kanbanCard\.create|moveKanbanCard/.test(read(f))]).toEqual([f, false]);
    }
    const accept = between(read("app/[locale]/projects/[slug]/revision-actions.ts"), "export async function acceptRevision", "export async function declineRevision");
    expect(accept).toMatch(/const byAgent = await isAgentRevision\(revision\.authorId\);\s*if \(byAgent\) credit = false;/);
    // credit is settled before the card is ever made.
    expect(accept.indexOf("if (byAgent) credit = false")).toBeLessThan(accept.indexOf("if (credit)"));
  });

  it("every caller names the task, so the right agent writes", () => {
    for (const f of ["lib/ideaFill.ts", "lib/actions/blockIteration.ts"]) {
      for (const call of read(f).match(/createAiSuggestion\([^;]*\);/g) ?? []) expect(call).toMatch(/task: /);
    }
  });
});
