import { answerByFor, briefAsText, currentText, mayTakeCheck, mayTakeDraft, parseLinks, type AiHelpState } from "@/lib/aiHelpRules";
import { ASSISTANT_TOOLS, HELP_TOOLS, toolsFor } from "@/lib/assistantToolRules";
import { scopeFromRequest, scopeString } from "@/lib/assistantOAuthRules";
import { handleRpc } from "@/lib/mcpProtocol";

const now = new Date("2026-12-29T12:00:00Z");
const later = new Date("2026-12-30T12:00:00Z");
const before = new Date("2026-12-29T11:00:00Z");
const base: AiHelpState = { status: "OPEN", version: 1, askedById: "leila", helperId: null, helperUntil: null, checkerId: null, checkerUntil: null, checkedAt: null };

describe("who can take what", () => {
  it("a draft: when it is free, or when the time ran out", () => {
    expect(mayTakeDraft(base, "niklas", now)).toBe(true);
    const taken = { ...base, status: "DRAFTING" as const, helperId: "niklas", helperUntil: later };
    expect(mayTakeDraft(taken, "omar", now)).toBe(false);
    expect(mayTakeDraft({ ...taken, helperUntil: before }, "omar", now)).toBe(true);
    expect(mayTakeDraft({ ...base, status: "SENT" }, "omar", now)).toBe(false);
  });
  it("a check: never one's own draft, and only once", () => {
    const h = { ...base, status: "CHECKING" as const, helperId: "niklas" };
    expect(mayTakeCheck(h, "niklas", now)).toBe(false);
    expect(mayTakeCheck(h, "omar", now)).toBe(true);
    // The one who asked reads it when it is sent, not before.
    expect(mayTakeCheck(h, "leila", now)).toBe(false);
    expect(mayTakeCheck({ ...h, checkerId: "omar", checkerUntil: later }, "ali", now)).toBe(false);
    expect(mayTakeCheck({ ...h, checkerId: "omar", checkerUntil: before }, "ali", now)).toBe(true);
    expect(mayTakeCheck({ ...h, checkedAt: before }, "ali", now)).toBe(false);
  });
});

it("answers are due at 16 Swedish time, winter and summer", () => {
  expect(answerByFor(1, now).toISOString()).toBe("2026-12-30T15:00:00.000Z");
  expect(answerByFor(7, new Date("2026-06-30T22:30:00Z")).toISOString()).toBe("2026-07-08T14:00:00.000Z");
});

it("only a few https addresses", () => {
  expect(parseLinks("")).toEqual([]);
  expect(parseLinks("https://a.se\nhttps://b.se/x")).toHaveLength(2);
  for (const bad of ["http://a.se", "javascript:alert(1)", "https://a.se https://b.se https://c.se https://d.se"]) expect(parseLinks(bad)).toBeNull();
});

it("shows the corrected text, and what was sent once it is", () => {
  expect(currentText({ status: "CHECKING", sentText: "förra", checkText: "rättad", draft: "utkast" })).toBe("rättad");
  expect(currentText({ status: "CHECKING", sentText: "förra", checkText: null, draft: "utkast" })).toBe("utkast");
  expect(currentText({ status: "SENT", sentText: "skickad", checkText: "rättad", draft: "utkast" })).toBe("skickad");
});

it("the task as text has all of it and nothing empty", () => {
  const s = briefAsText({ project: "Cykelköket", card: "Inbjudan", about: null, need: "Skriv", material: "", links: [], changeNote: "Plats", previous: "Hej" }, "sv");
  expect(s).toMatch(/Cykelköket[\s\S]*Inbjudan[\s\S]*Skriv[\s\S]*Hej[\s\S]*Plats/);
  expect(s).not.toMatch(/null|undefined|Länkar/);
  const en = briefAsText({ project: "Bikes", card: "Invite", about: null, need: "Write", material: "Sat", links: ["https://a.se"], changeNote: "Place", previous: "Hi" }, "en");
  expect(en).toMatch(/^Project: Bikes/);
  expect(en).not.toMatch(/[åäö]|Uppgift/);
});

describe("a HELP connection", () => {
  const help = HELP_TOOLS.map((t) => t.name);
  const run = jest.fn(async (name: string) => ({ text: name }));
  it("has its three tools and no other connection has them", () => {
    expect(help).toEqual(["next_work", "submit_work", "release_work"]);
    expect(toolsFor("HELP").map((t) => t.name)).toEqual(help);
    expect(toolsFor("HELP", "agent")).toEqual([]);
    for (const scope of ["READ", "SUGGEST"] as const) for (const t of toolsFor(scope)) expect(help).not.toContain(t.name);
  });
  it("can't call any other tool", async () => {
    for (const t of ASSISTANT_TOOLS) {
      expect(await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: t.name, arguments: {} } }, { scope: "HELP", run })).toMatchObject({ error: { code: -32602 } });
    }
    expect(run).not.toHaveBeenCalled();
  });
  it("is only given when it is asked for by name", () => {
    expect(scopeFromRequest("help")).toBe("HELP");
    expect(scopeFromRequest("read suggest help")).toBe("SUGGEST");
    expect(scopeFromRequest(undefined)).toBe("SUGGEST");
    expect(scopeString("HELP")).toBe("help");
  });
});
