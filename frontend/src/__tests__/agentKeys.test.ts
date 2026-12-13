import { readFileSync } from "node:fs";
import path from "node:path";
import { agentMayWorkIn, AGENT_CARD_COLUMN, AGENT_PROJECT_WHERE, isAgentRole } from "@/lib/agentKeyRules";
import { ASSISTANT_TOOLS, toolsFor } from "@/lib/assistantToolRules";
import { AGENT_INSTRUCTIONS, handleRpc } from "@/lib/mcpProtocol";
import { AGENT_ROLE_KEYS } from "@/lib/aiAgents";

// Agent keys (#635): an outside assistant works on /mcp as one of the agent
// roles, only in published projects whose team hasn't switched AI off.

const open = { publishedAt: new Date(), removedAt: null, hiddenAt: null, archivedAt: null, aiMode: "ASSIST" as const };

describe("agent keys", () => {
  it("knows the six roles and nothing else", () => {
    for (const r of AGENT_ROLE_KEYS) expect(isAgentRole(r)).toBe(true);
    expect(isAgentRole("steward")).toBe(false);
    expect(isAgentRole(null)).toBe(false);
  });

  it("works only in published projects that haven't switched AI off", () => {
    expect(agentMayWorkIn(open)).toBe(true);
    expect(agentMayWorkIn({ ...open, aiMode: null })).toBe(true);
    expect(agentMayWorkIn({ ...open, aiMode: "AGENT" })).toBe(true);
    expect(agentMayWorkIn({ ...open, aiMode: "MANUAL" })).toBe(false);
    expect(agentMayWorkIn({ ...open, publishedAt: null })).toBe(false);
    expect(agentMayWorkIn({ ...open, removedAt: new Date() })).toBe(false);
    expect(agentMayWorkIn({ ...open, hiddenAt: new Date() })).toBe(false);
    expect(agentMayWorkIn({ ...open, archivedAt: new Date() })).toBe(false);
  });

  it("lists projects by the same rule", () => {
    expect(AGENT_PROJECT_WHERE).toMatchObject({ publishedAt: { not: null }, removedAt: null, hiddenAt: null, archivedAt: null });
    expect(AGENT_PROJECT_WHERE.OR).toEqual([{ aiMode: null }, { aiMode: { not: "MANUAL" } }]);
  });

  it("an agent gets the projects open to agents instead of a member's own, and can't move cards", () => {
    const agent = toolsFor("SUGGEST", "agent").map((t) => t.name);
    expect(agent).toContain("agent_projects");
    for (const n of ["my_projects", "my_todo", "submit_card_for_review"]) expect(agent).not.toContain(n);
    expect(toolsFor("SUGGEST", "member").map((t) => t.name)).not.toContain("agent_projects");
    // minus the member-only three and the tools bound to a role (#703, #705)
    expect(agent).toHaveLength(ASSISTANT_TOOLS.length - 3 - ASSISTANT_TOOLS.filter((t) => t.roles).length);
  });

  it("tells the assistant it works as an agent, and refuses member-only tools", async () => {
    const run = jest.fn(async () => ({ text: "ok" }));
    const init = (await handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, { scope: "SUGGEST", kind: "agent", run })) as { result: { instructions: string } };
    expect(init.result.instructions).toBe(AGENT_INSTRUCTIONS);
    const call = (await handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "my_todo", arguments: {} } }, { scope: "SUGGEST", kind: "agent", run })) as { error: { code: number } };
    expect(call.error.code).toBe(-32602);
    expect(run).not.toHaveBeenCalled();
  });

  it("an agent's tools speak of the agent, not of a member's own assistant", () => {
    const text = JSON.stringify(toolsFor("SUGGEST", "agent"));
    for (const member of ["my_projects", "jag är med i", "via min assistent", "Att göra"]) expect(text).not.toContain(member);
    expect(text).toContain("från agent_projects");
    expect(text).toContain("Önskelistan");
    const memberText = JSON.stringify(toolsFor("SUGGEST", "member"));
    expect(memberText).toContain("via min assistent");
  });

  it("an agent's cards wait in the wishlist", () => {
    expect(AGENT_CARD_COLUMN).toBe("BACKLOG");
  });

  it("the route takes an agent key only through the AGENT scope, and logs the key", () => {
    const keys = readFileSync(path.join(__dirname, "..", "lib/agentKeys.ts"), "utf8");
    expect(keys).toMatch(/verifyApiKey\(token, "AGENT"\)/);
    const tools = readFileSync(path.join(__dirname, "..", "lib/assistantTools.ts"), "utf8");
    expect(tools).toMatch(/assistantAction\.create\(\{ data: \{ connectionId, apiKeyId,/);
    expect(tools).toMatch(/!toolsFor\("SUGGEST", ctx\.actor\.kind, ctx\.actor\.kind === "agent" \? ctx\.actor\.role : undefined\)\.some/);
  });
});
