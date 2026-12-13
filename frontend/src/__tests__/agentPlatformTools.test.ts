import { readFileSync } from "node:fs";
import path from "node:path";
import { toolsFor } from "@/lib/assistantToolRules";
import { handleRpc } from "@/lib/mcpProtocol";
import { AGENT_ROLE_KEYS } from "@/lib/aiAgents";
import { parseClosesOn } from "../lib/agentPlatformTools";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/notify", () => ({ createNotification: jest.fn() }));
jest.mock("../lib/challenges", () => ({ canManageChallenges: jest.fn(), uniqueChallengeSlug: jest.fn() }));

// Agentmandat steg 1 (#703): the communicator drafts organisations and
// challenges; nothing it does is public until a person acts.

const PLATFORM_TOOLS = ["create_organisation", "create_challenge"];
const names = (tools: { name: string }[]) => tools.map((t) => t.name);

describe("agentmandat steg 1", () => {
  it("only the communicator's key gets the tools", () => {
    for (const role of AGENT_ROLE_KEYS) {
      const has = PLATFORM_TOOLS.every((n) => names(toolsFor("SUGGEST", "agent", role)).includes(n));
      expect([role, has]).toEqual([role, role === "communications"]);
    }
    expect(names(toolsFor("SUGGEST", "agent"))).not.toContain("create_organisation");
    expect(names(toolsFor("SUGGEST", "member"))).not.toContain("create_organisation");
    expect(names(toolsFor("READ", "agent", "communications"))).not.toContain("create_challenge");
  });

  it("the MCP server lists them only for that role", async () => {
    const list = async (role?: (typeof AGENT_ROLE_KEYS)[number]) =>
      names(((await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { scope: "SUGGEST", kind: "agent", role, run: async () => ({ text: "" }) })) as { result: { tools: { name: string }[] } }).result.tools);
    expect(await list("communications")).toEqual(expect.arrayContaining(PLATFORM_TOOLS));
    expect(await list("analyst")).not.toContain("create_challenge");
  });

  it("reads a closing day as the end of that day, and refuses what isn't a date", () => {
    expect(parseClosesOn("2027-02-03")?.toISOString()).toBe("2027-02-03T23:59:00.000Z");
    expect(parseClosesOn("2027-02-30")).toBeNull();
    expect(parseClosesOn("3 februari")).toBeNull();
  });

  it("never publishes, verifies or lists anything", () => {
    // What it reads (select: { ... }) may name the fields; what it writes may not set them.
    const src = readFileSync(path.join(__dirname, "..", "lib/agentPlatformTools.ts"), "utf8").replace(/select: \{[^}]*\}/g, "");
    expect(src).not.toMatch(/publishedAt/);
    expect(src).not.toMatch(/verified:\s*true/);
    expect(src).not.toMatch(/isPublic:\s*true/);
    expect(src).toMatch(/isPublic: false/);
    expect(src).not.toMatch(/\.(update|upsert|delete)(Many)?\(/);
  });
});
