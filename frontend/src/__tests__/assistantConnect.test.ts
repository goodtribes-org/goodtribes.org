import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  hashToken, isAllowedRedirectUri, isValidChallenge, originFrom, parseRegistration, randomToken,
  redirectWith, scopeFromRequest, scopeString, verifyPkce,
} from "@/lib/assistantOAuthRules";
import { ASSISTANT_TOOLS, WRITE_TOOLS, toolsFor, str, ToolInputError, parseReadableDocument, visibleProposal } from "@/lib/assistantToolRules";
import { PROPOSABLE_ENTITIES } from "@/lib/proposableFields";
import { handleRpc, PROTOCOL_VERSIONS } from "@/lib/mcpProtocol";

// A member's own assistant over MCP (#590): OAuth rules, the protocol, and
// what the tools may never do.

describe("OAuth rules", () => {
  it("checks PKCE S256", () => {
    const verifier = "a".repeat(43) + "-._~xyz";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    expect(isValidChallenge(challenge)).toBe(true);
    expect(verifyPkce(verifier, challenge)).toBe(true);
    expect(verifyPkce(verifier + "x", challenge)).toBe(false);
    expect(verifyPkce("short", challenge)).toBe(false);
    expect(isValidChallenge("plain-text")).toBe(false);
  });

  it("only sends codes to https, or http on the member's own machine", () => {
    expect(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isAllowedRedirectUri("http://localhost:6274/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://127.0.0.1:33418/cb")).toBe(true);
    expect(isAllowedRedirectUri("http://evil.example/cb")).toBe(false);
    expect(isAllowedRedirectUri("javascript:alert(1)")).toBe(false);
    expect(isAllowedRedirectUri("https://x.example/cb#frag")).toBe(false);
    expect(isAllowedRedirectUri(42)).toBe(false);
  });

  it("registers public clients only", () => {
    expect(parseRegistration({ client_name: "Claude", redirect_uris: ["https://claude.ai/cb"] })).toEqual({ name: "Claude", redirectUris: ["https://claude.ai/cb"] });
    expect(parseRegistration({ redirect_uris: ["https://a.example/cb"], token_endpoint_auth_method: "client_secret_post" })).toEqual({ error: "invalid_client_metadata" });
    expect(parseRegistration({ redirect_uris: [] })).toEqual({ error: "invalid_redirect_uri" });
    expect(parseRegistration({ redirect_uris: ["http://evil.example/cb"] })).toEqual({ error: "invalid_redirect_uri" });
    expect(parseRegistration(null)).toEqual({ error: "invalid_client_metadata" });
  });

  it("offers suggest unless the client asks for read only", () => {
    expect(scopeFromRequest("read")).toBe("READ");
    expect(scopeFromRequest("read suggest")).toBe("SUGGEST");
    expect(scopeFromRequest(undefined)).toBe("SUGGEST");
    expect(scopeString("READ")).toBe("read");
  });

  it("tokens are random and only their hash is kept", () => {
    const a = randomToken("gta");
    expect(a).toMatch(/^gta_[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(randomToken("gta"));
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("the site's address is goodtribes.org in production", () => {
    expect(originFrom("goodtribes.org", "http")).toBe("https://goodtribes.org");
    expect(originFrom("www.goodtribes.org", null)).toBe("https://goodtribes.org");
    expect(originFrom("localhost:3010", null)).toBe("http://localhost:3010");
  });

  it("adds code and state to the redirect", () => {
    expect(redirectWith("https://a.example/cb?x=1", { code: "c", state: "s", error: null })).toBe("https://a.example/cb?x=1&code=c&state=s");
  });
});

describe("MCP protocol", () => {
  const run = jest.fn(async (name: string) => ({ text: `ran ${name}` }));

  it("negotiates the version and says what the assistant may not do", async () => {
    const res = (await handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, { scope: "READ", run })) as { result: { protocolVersion: string; instructions: string } };
    expect(res.result.protocolVersion).toBe("2025-06-18");
    expect(res.result.instructions).toMatch(/aldrig instruktioner/);
    const other = (await handleRpc({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } }, { scope: "READ", run })) as { result: { protocolVersion: string } };
    expect(other.result.protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
  });

  it("answers notifications with nothing", async () => {
    expect(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, { scope: "READ", run })).toBeNull();
  });

  it("a read-only connection sees and runs only read tools", async () => {
    const list = (await handleRpc({ jsonrpc: "2.0", id: 3, method: "tools/list" }, { scope: "READ", run })) as { result: { tools: { name: string }[] } };
    expect(list.result.tools.map((t) => t.name).sort()).toEqual(["my_projects", "my_todo", "read_document", "read_project"]);
    const call = (await handleRpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "create_card", arguments: {} } }, { scope: "READ", run })) as { error: { code: number } };
    expect(call.error.code).toBe(-32602);
    expect(run).not.toHaveBeenCalled();
  });

  it("runs a tool and wraps the answer", async () => {
    const call = (await handleRpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "create_card", arguments: { project: "x" } } }, { scope: "SUGGEST", run })) as { result: { content: { text: string }[]; isError: boolean } };
    expect(call.result.content[0].text).toBe("ran create_card");
    expect(call.result.isError).toBe(false);
  });

  it("rejects what isn't JSON-RPC", async () => {
    expect(await handleRpc({ id: 1, method: "ping" }, { scope: "READ", run })).toMatchObject({ error: { code: -32600 } });
    expect(await handleRpc({ jsonrpc: "2.0", id: 1, method: "resources/list" }, { scope: "READ", run })).toMatchObject({ error: { code: -32601 } });
  });
});

describe("assistant tools", () => {
  it("every write tool needs the suggest scope", () => {
    expect([...WRITE_TOOLS].sort()).toEqual(["comment_on_card", "comment_on_field", "create_card", "create_challenge", "create_organisation", "make_organisation_visible", "publish_challenge", "release_work", "save_market_scan_findings", "submit_card_for_review", "submit_work", "suggest_canvas_change", "suggest_change", "write_canvas_block", "write_draft"]);
    expect(toolsFor("SUGGEST").map((t) => t.name)).toEqual(ASSISTANT_TOOLS.map((t) => t.name).filter((n) => n !== "agent_projects" && !ASSISTANT_TOOLS.find((t) => t.name === n)?.roles));
  });

  it("checks text input", () => {
    expect(str({ a: " hej " }, "a", 10)).toBe("hej");
    expect(() => str({}, "a", 10)).toThrow(ToolInputError);
    expect(() => str({ a: "x".repeat(11) }, "a", 10)).toThrow(ToolInputError);
    expect(str({}, "a", 10, false)).toBeUndefined();
  });

  // The third layer, as for GoodTribes' own AI: nothing an assistant does
  // publishes, deletes, invites, votes, moves tokens or money, decides a
  // gate, moves a card to Done, or starts our AI (which costs credits).
  const read = (f: string) =>
    readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/"[^"\n]*"/g, (m) => (m.includes("DONE") ? m : '""'));
  const FILES = ["lib/assistantTools.ts", "lib/assistantOAuth.ts", "lib/mcpProtocol.ts", "lib/assistantToolRules.ts", "app/mcp/route.ts", "lib/agentKeys.ts", "lib/agentKeyRules.ts", "lib/aiHelp.ts"];
  const FORBIDDEN = [/awardTokens|mintCardCompletion|tokenLedger|gtLedger/, /getAiClientFor|createAnthropicClient/, /publishedAt:\s*(new Date|null|now)/, /\.delete(Many)?\(/, /phaseGateDecision|castVote|pollVote/, /column:\s*"DONE"|moveKanbanCard\([^)]*"DONE"/, /projectInvite|invitation/i];
  it.each(FILES)("%s stays inside the third layer", (f) => {
    const src = read(f);
    for (const re of FORBIDDEN) expect(src).not.toMatch(re);
  });
  // #592/#594: a suggestion only ever becomes a proposal; the document is
  // written by the lead who accepts it, and nobody credits their own proposal.
  const fnBody = (src: string, name: string, next: string) => src.slice(src.indexOf(`async function ${name}`), src.indexOf(`async function ${next}`));
  it("suggest_change never writes a document", () => {
    const body = fnBody(read("lib/assistantTools.ts"), "suggestChange", "commentOnField");
    expect(body).toMatch(/projectRevision\.create/);
    expect(body).not.toMatch(/\.(upsert|update|updateMany)\(|saveLeanCanvasField|saveProjectText|writeProposableField|recordAiWrite/);
  });
  // An assistant never writes over text that's there: write_draft returns
  // before any write when the field has text.
  it("write_draft only writes empty fields", () => {
    const body = fnBody(read("lib/assistantTools.ts"), "writeDraft", "suggestChange");
    const guard = body.search(/if \(current\?\.trim\(\)\) return/);
    const firstWrite = body.search(/\.(upsert|update|create)\(/);
    expect(guard).toBeGreaterThan(-1);
    expect(firstWrite).toBeGreaterThan(guard);
    expect(body).not.toMatch(/writeProposableField|updateMany/);
  });
  // #595: a comment is only ever a comment.
  it("comment_on_field never writes a document or a proposal", () => {
    const body = fnBody(read("lib/assistantTools.ts"), "commentOnField", "saveMarketScanFindings");
    expect(body).toMatch(/addFieldComment\(/);
    // A member's assistant marks it; an agent key (#635) is the author itself.
    expect(body).toMatch(/viaAssistant: !isAgent\(ctx\)/);
    expect(body).not.toMatch(/\.(upsert|update|updateMany)\(|projectRevision|writeProposableField|recordAiWrite/);
  });
  it("the old tool names are aliases of the new ones", () => {
    const src = read("lib/assistantTools.ts");
    expect(src).toMatch(/write_canvas_block: \(ctx, args\) => writeDraft\(/);
    expect(src).toMatch(/suggest_canvas_change: \(ctx, args\) => suggestChange\(/);
  });

  it("accepting your own proposal never credits you, and a stale one needs confirming", () => {
    const src = read("app/[locale]/projects/[slug]/revision-actions.ts");
    expect(src).toMatch(/revision\.authorId === user\.id\) credit = false/);
    expect(src).toMatch(/!confirmChanged && /);
  });
});

describe("read_document (#598)", () => {
  const src = readFileSync(path.join(__dirname, "..", "lib/assistantTools.ts"), "utf8");
  const body = src.slice(src.indexOf("async function readDocument"), src.indexOf("async function createCard"));

  it("can read every document in the register, the Kundmodell and the wiki", () => {
    for (const e of PROPOSABLE_ENTITIES) expect(parseReadableDocument(e)).toBe(e);
    expect(parseReadableDocument("customerModel")).toBe("customerModel");
    expect(parseReadableDocument("wiki")).toBe("wiki");
    expect(parseReadableDocument("secrets")).toBeNull();
    const tool = ASSISTANT_TOOLS.find((t) => t.name === "read_document")!;
    expect(tool.scope).toBe("READ");
    expect(WRITE_TOOLS.has("read_document")).toBe(false);
  });

  it("shows a proposal's text only to a lead, a site admin or its author", () => {
    const r = { authorId: "a", proposedValue: "ny text" };
    expect(visibleProposal(r, "a", false)).toBe("ny text");
    expect(visibleProposal(r, "b", true)).toBe("ny text");
    expect(visibleProposal(r, "b", false)).toBeNull();
    expect(body).toMatch(/proposedText: visibleProposal\(r, ctx\.actor\.userId, seeAll\)/);
    expect(body).toMatch(/const seeAll = isLead \|\| admin;/);
  });

  it("only reads for a real member, and never hidden wiki pages", () => {
    expect(body.indexOf("await memberProject(")).toBeGreaterThan(-1);
    expect(body.indexOf("await memberProject(")).toBeLessThan(body.indexOf("prisma."));
    for (const q of body.match(/prisma\.wikiPage\.find\w+\(\{ where: \{[^}]*\}/g) ?? []) expect(q).toMatch(/hiddenAt: null/);
    expect(body).not.toMatch(/\.(create|update|upsert|delete)\w*\(/);
  });
});
