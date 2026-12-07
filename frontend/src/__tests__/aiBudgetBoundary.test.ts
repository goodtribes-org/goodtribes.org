import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/redis", () => ({}));
import { aiGateMessage } from "../lib/aiMode";

// A project always works (AI-motorns plan steg 12, #524, riktlinje 6): AI is a
// tool in the project, never a condition for it. Only the AI modules and the
// places that show credits, or hide or explain an AI button, may read the
// budget. A new file that does has to be added here with its reason, so that
// nobody lets an ordinary feature depend on the credits by accident.

const SRC = path.join(__dirname, "..");

// Reading the budget: the credit, limit, charge and call-log modules, and the
// site-wide pause.
const READS_BUDGET =
  /["']@\/lib\/(aiCredits|aiLimits|aiCharge|coachCharge|aiCallLog)["']|\b(isAiSitePaused|getAiSiteSpend|isAiTemporarilyUnavailable)\b/;

// The AI modules themselves.
const AI_MODULE = /^lib\/(ai[A-Za-z]*|coach[A-Za-z]*|anthropic)\.ts$/;

const ALLOWED: Record<string, string> = {
  "app/[locale]/projects/[slug]/(workspace)/edit/page.tsx": "AI-inställningar shows the project's credits",
  "app/[locale]/projects/[slug]/(workspace)/edit/AiCreditsPanel.tsx": "AI-inställningar shows the project's credits",
  "app/[locale]/projects/[slug]/(workspace)/edit/AiModeSettings.tsx": "AI-inställningar shows the project's credits",
  "lib/actions/aiModeSettings.ts": "a lead applies for more credits",
  "app/[locale]/projects/[slug]/(workspace)/moten/[meetingId]/page.tsx": "hides the meeting suggestions button while AI is paused",
  "app/[locale]/projects/[slug]/(workspace)/updates/new/page.tsx": "hides the update draft button while AI is paused",
  "app/[locale]/site-admin/ai-credits/page.tsx": "site admins grant credits and read the usage",
  "app/[locale]/site-admin/ai-credits/actions.ts": "site admins grant credits and top up pools",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return f === "__tests__" || f === "node_modules" ? [] : files(p);
    return /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe("a project always works (steg 12)", () => {
  const readers = files(SRC)
    .map((f) => path.relative(SRC, f).split(path.sep).join("/"))
    .filter((f) => !AI_MODULE.test(f))
    .filter((f) => READS_BUDGET.test(readFileSync(path.join(SRC, f), "utf8")));

  it("only the AI modules and the listed places read the AI budget", () => {
    expect(readers.filter((f) => !(f in ALLOWED))).toEqual([]);
  });

  it("every listed place still reads it (no stale entries)", () => {
    expect(Object.keys(ALLOWED).filter((f) => !readers.includes(f))).toEqual([]);
  });

  it("says which account ran out, and that the rest works", () => {
    const project = aiGateMessage("budget_exceeded");
    const intro = aiGateMessage("budget_exceeded", "INTRO_POOL");
    const platform = aiGateMessage("budget_exceeded", "PLATFORM_POOL");
    const site = aiGateMessage("not_configured");
    expect(new Set([project, intro, platform, site]).size).toBe(4);
    expect(project).toMatch(/Projektets krediter/);
    expect(project).toMatch(/Allt annat i projektet fungerar som vanligt/);
    expect(intro).toMatch(/Introduktionens/);
    expect(platform).toMatch(/GoodTribes egna/);
    expect(site).toMatch(/hela GoodTribes.*Allt annat fungerar som vanligt/);
  });
});
