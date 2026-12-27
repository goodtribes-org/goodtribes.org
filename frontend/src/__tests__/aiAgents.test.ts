import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
jest.mock("../lib/prisma", () => ({ prisma: {} }));
import { AI_TASKS, type AiTaskKey } from "../lib/aiTasks";
import { AGENT_ROLES, AGENT_ROLE_KEYS, STEWARD, LEGACY_AI_EMAIL, isAgentEmail, roleForEmail, tasksForRole } from "../lib/aiAgents";
import { AGENT_LOOKS } from "../lib/agentLooks";

// Steg 14 (#526): the AI works in six roles. Every task belongs to one, the
// agents can't sign in, and they write only through the approval paths:
// suggestions, drafts and posts a person reads, and cards nobody is paid for
// until a person does them or a lead approves them. A new place that writes as
// an agent has to be listed here with what it writes.

const SRC = path.join(__dirname, "..");

const WRITES_AS_AGENT: Record<string, string> = {
  "lib/fundingCalls/autoPublish.ts": "imported funding calls published automatically by Stiftelsen GoodTribes (beslut 10, #681)",
  "lib/aiThreadReply.ts": "the idea developer's posts in Idéverkstaden",
  "lib/dreamReply.ts": "the coach's turns in Drömsamtalet",
  "lib/coachOfferRun.ts": "a wiki draft the person asked the coach for",
  "lib/marketScan.ts": "the analyst's market scan entries, which the team confirms",
  "lib/ideaFill.ts": "Idé drafts and open cards (nobody is paid until a person does them)",
  "lib/aiSuggestions.ts": "suggestions for a field as proposed changes a person accepts or declines (#596)",
  "lib/phaseFill.ts": "phase drafts the team reviews",
  "lib/impactModelVersions.ts": "a saved version of the impact model draft",
  "lib/gateDecision.ts": "cards from a gate decision a person took",
  "lib/ideaStepCards.ts": "the Idé step cards, and an AI-done step's card parked in Review for a lead",
  "lib/provenStart.ts": "the open cards of a project started from Det fungerar redan (#1028); nobody is paid until a person does them",
  "lib/tokens.ts": "routes an agent's award to the stewardship account; never mints on its own",
  "app/[locale]/ideaverkstad/actions.ts": "the opening question in a new Idéverkstad thread",
  "app/[locale]/ideaverkstad/[roomId]/plan/actions.ts": "the plan's draft cards a person turns into a project",
  "app/[locale]/projects/new/guide-actions.ts": "Drömguiden's questions in the transcript",
  "app/[locale]/projects/new/samtal/actions.ts": "Drömsamtalet's turns and its wishlist cards",
  "app/[locale]/projects/[slug]/(workspace)/ide/actions.ts": "the interview guide draft and cards from the Idé gate decision",
  "app/[locale]/projects/[slug]/(workspace)/uppstart/actions.ts": "cards and success criteria from the Uppstart gate decision",
  "app/[locale]/projects/[slug]/(workspace)/lansering/actions.ts": "cards from the Lansering gate decision",
  "app/[locale]/projects/[slug]/arbetsyta/agent-actions.ts": "a channel summary a member chose to post (steg 14b)",
  "lib/agentKeys.ts": "an agent key's work on /mcp (#635): proposals, drafts in empty fields, comments, unconfirmed findings and wishlist cards",
  "lib/aiCostWatch.ts": "Analytikern switches a cost stop ON (the background brake or ai-azure-stop) on danger, never off (#736)",
  "lib/adminOps.ts": "a site admin makes an agent a project's owner and initiator through the admin API (ownership.set, #641)",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return f === "__tests__" || f === "node_modules" ? [] : files(p);
    return /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe("agent roles (steg 14)", () => {
  it("every task belongs to a role; only GoodTribes' own platform work has none", () => {
    for (const key of Object.keys(AI_TASKS) as AiTaskKey[]) {
      const task = AI_TASKS[key];
      if (task.agentRole === null) expect([key, task.payer]).toEqual([key, "platform-pool"]);
      else expect(AGENT_ROLE_KEYS).toContain(task.agentRole);
    }
  });

  it("every role carries out at least one task", () => {
    for (const role of AGENT_ROLE_KEYS) expect(tasksForRole(role).length).toBeGreaterThan(0);
  });

  it("no agent account can sign in: their addresses can't receive a magic link", () => {
    for (const role of AGENT_ROLE_KEYS) expect(AGENT_ROLES[role].email).toMatch(/\.invalid$/);
    expect(STEWARD.email).toMatch(/\.invalid$/);
    expect(new Set(AGENT_ROLE_KEYS.map((r) => AGENT_ROLES[r].email)).size).toBe(AGENT_ROLE_KEYS.length);
  });

  it("every agent account has its own picture, and the file is there (#643)", () => {
    const images = [...AGENT_ROLE_KEYS.map((r) => AGENT_ROLES[r].image), STEWARD.image];
    expect(new Set(images).size).toBe(images.length);
    for (const img of images) {
      expect(img).toMatch(/^\/agents\/[a-z]+\.(svg|webp)$/);
      expect(statSync(path.join(__dirname, "..", "..", "public", img)).isFile()).toBe(true);
    }
  });

  it("the figures are real files with their real role behind them (#942)", () => {
    for (const role of AGENT_ROLE_KEYS) {
      const { face, figure } = AGENT_LOOKS[role];
      expect(AGENT_ROLES[role].image).toBe(face);
      if (figure) expect(statSync(path.join(__dirname, "..", "..", "public", figure.src)).isFile()).toBe(true);
      expect(roleForEmail(AGENT_ROLES[role].email)).toBe(role);
    }
    expect(roleForEmail(STEWARD.email)).toBeNull();
    expect(roleForEmail("someone@example.org")).toBeNull();
    // StepAiHelp shows the idea developer's figure beside this task's button.
    expect(AI_TASKS["uppstart.draft"].agentRole).toBe("idea-developer");
  });

  it("knows every agent account, the old AI participant included", () => {
    expect(isAgentEmail(STEWARD.email)).toBe(true);
    expect(isAgentEmail(LEGACY_AI_EMAIL)).toBe(true);
    expect(isAgentEmail(AGENT_ROLES.coach.email.toUpperCase())).toBe(true);
    expect(isAgentEmail("someone@example.org")).toBe(false);
  });

  const writers = files(SRC)
    .map((f) => path.relative(SRC, f).split(path.sep).join("/"))
    .filter((f) => f !== "lib/aiAgents.ts")
    .filter((f) => /\b(getAgentUser|getStewardUser)\(/.test(readFileSync(path.join(SRC, f), "utf8")));

  it("only the listed places write as an agent", () => {
    expect(writers.filter((f) => !(f in WRITES_AS_AGENT))).toEqual([]);
  });

  it("every listed place still does (no stale entries)", () => {
    expect(Object.keys(WRITES_AS_AGENT).filter((f) => !writers.includes(f))).toEqual([]);
  });

  it("no place that writes as an agent mints tokens or moves a card to Done on anyone's behalf but the signed-in person's", () => {
    for (const f of writers.filter((w) => w !== "lib/tokens.ts")) {
      const src = readFileSync(path.join(SRC, f), "utf8");
      // A person's own "Klar" (moveKanbanCard(..., "DONE", session.user.id)) is theirs to do.
      const agentDone = /moveKanbanCard\([^)]*"DONE",(?!\s*session\.user\.id\b)/.test(src);
      expect([f, agentDone || /mintCardCompletion\(|awardTokens\(/.test(src)]).toEqual([f, false]);
    }
  });
});
