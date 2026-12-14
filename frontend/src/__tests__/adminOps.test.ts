import fs from "fs";
import path from "path";
import { ADMIN_OPS, BACKGROUND_OPS, blocksToWrite, checkBearer, gateBriefAllowed, parseAdminOpRequest, parseOwnerTarget } from "@/lib/adminOpsRules";

// The admin API (#584): what it accepts, and what it can never do.

const base = { projects: ["plantera"], actingAs: "Admin@Example.org", requestedBy: "claude-code" };

describe("admin API rules", () => {
  it("only the listed ops exist, and only the AI ones run as jobs", () => {
    expect([...ADMIN_OPS]).toEqual(["status", "canvas.set-block", "market-scan", "gate.brief", "ownership.set", "membership.leave", "uppstart.prefill"]);
    expect([...BACKGROUND_OPS]).toEqual(["market-scan", "gate.brief"]);
  });

  it("parses a request and refuses an unknown action or a bad one", () => {
    const ok = parseAdminOpRequest({ ...base, action: "status", projects: ["plantera", "plantera", "golf"] });
    expect(ok).toEqual({ ok: true, req: { action: "status", projects: ["plantera", "golf"], actingAs: "admin@example.org", requestedBy: "claude-code" } });
    expect(parseAdminOpRequest({ ...base, action: "publish" }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "gate.decide" }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "status", projects: [] }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "status", projects: ["../x"] }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "status", projects: Array.from({ length: 51 }, (_, i) => `p${i}`) }).ok).toBe(false);
    // actingAs is only for the shared token; with an API key it can be left out.
    const noActor = parseAdminOpRequest({ ...base, action: "status", actingAs: undefined });
    expect(noActor.ok && noActor.req.actingAs).toBeUndefined();
    expect(parseAdminOpRequest({ ...base, action: "status", actingAs: "cmabc123def456" }).ok).toBe(true);
    expect(parseAdminOpRequest({ ...base, action: "status", actingAs: "not an id" }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "status", requestedBy: " " }).ok).toBe(false);
  });

  it("ownership.set needs a person or an agent role, and a reason", () => {
    expect(parseOwnerTarget("agent:idea-developer")).toEqual({ kind: "agent", role: "idea-developer" });
    expect(parseOwnerTarget("agent:boss")).toBeNull();
    expect(parseOwnerTarget(" Mattias@Example.org ")).toEqual({ kind: "user", idOrEmail: "mattias@example.org" });
    expect(parseOwnerTarget("cmabc123def456")).toEqual({ kind: "user", idOrEmail: "cmabc123def456" });
    expect(parseOwnerTarget("not an id")).toBeNull();

    const ok = parseAdminOpRequest({ ...base, action: "ownership.set", projects: ["plantera", "golf"], to: "agent:idea-developer", reason: " Demoprojekt " });
    expect(ok.ok && ok.req).toMatchObject({ owner: { kind: "agent", role: "idea-developer" }, reason: "Demoprojekt", initiator: true, dryRun: false });
    const dry = parseAdminOpRequest({ ...base, action: "ownership.set", to: "a@b.se", reason: "x", initiator: false, dryRun: true });
    expect(dry.ok && dry.req).toMatchObject({ initiator: false, dryRun: true });
    expect(parseAdminOpRequest({ ...base, action: "ownership.set", to: "agent:idea-developer" }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "ownership.set", to: "agent:idea-developer", reason: "x".repeat(501) }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "ownership.set", reason: "x" }).ok).toBe(false);
  });

  it("membership.leave takes only the projects: it is always the caller who leaves", () => {
    const ok = parseAdminOpRequest({ ...base, action: "membership.leave", projects: ["plantera", "golf"], to: "someone@else.se" });
    expect(ok.ok && ok.req).toEqual({ action: "membership.leave", projects: ["plantera", "golf"], actingAs: "admin@example.org", requestedBy: "claude-code" });
    const src = fs.readFileSync(path.join(__dirname, "..", "lib/adminOps.ts"), "utf8");
    expect(src).toMatch(/leaveProjectMembership\(\{ id: p\.id, ownerId: p\.ownerId \}, actor\.id\)/);
  });

  it("canvas.set-block takes one project and known, non-empty blocks", () => {
    const ok = parseAdminOpRequest({ ...base, action: "canvas.set-block", blocks: { purpose: "  Syfte  ", impact: "Mer" } });
    expect(ok.ok && ok.req.blocks).toEqual({ purpose: "Syfte", impact: "Mer" });
    expect(ok.ok && ok.req.overwrite).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "canvas.set-block", projects: ["a", "b"], blocks: { purpose: "x" } }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "canvas.set-block", blocks: { owner: "x" } }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "canvas.set-block", blocks: { purpose: " " } }).ok).toBe(false);
    expect(parseAdminOpRequest({ ...base, action: "canvas.set-block", blocks: {} }).ok).toBe(false);
  });

  it("never overwrites a filled block unless asked", () => {
    const existing = { purpose: "Teamets syfte", impact: "  " };
    expect(blocksToWrite(existing, { purpose: "Nytt", impact: "Ny impact" }, false)).toEqual({ write: [["impact", "Ny impact"]], kept: ["purpose"] });
    expect(blocksToWrite(existing, { purpose: "Nytt" }, true)).toEqual({ write: [["purpose", "Nytt"]], kept: [] });
    expect(blocksToWrite(null, { purpose: "Nytt" }, false).write).toHaveLength(1);
  });

  it("uppstart.prefill takes only the projects, and goes through the same start as a new project (#725)", () => {
    const ok = parseAdminOpRequest({ ...base, action: "uppstart.prefill", projects: ["plantera", "golf"] });
    expect(ok.ok && ok.req).toEqual({ action: "uppstart.prefill", projects: ["plantera", "golf"], actingAs: "admin@example.org", requestedBy: "claude-code" });
    const src = fs.readFileSync(path.join(__dirname, "..", "lib/adminOps.ts"), "utf8");
    expect(src).toMatch(/prefillUppstartForExisting\(\{ projectId: p\.id, projectSlug: p\.slug, userId: actor\.id \}\)/);
  });

  it("the gate brief is the Idé phase's only", () => {
    expect(gateBriefAllowed("IDEA")).toBe(true);
    expect(gateBriefAllowed("SPRINT")).toBe(true);
    expect(gateBriefAllowed("PILOT")).toBe(false);
  });

  it("the token check fails closed", () => {
    expect(checkBearer("Bearer s3cret", undefined)).toBe("not_configured");
    expect(checkBearer("Bearer s3cret", "")).toBe("not_configured");
    expect(checkBearer(null, "s3cret")).toBe("unauthorized");
    expect(checkBearer("Bearer s3cre", "s3cret")).toBe("unauthorized");
    expect(checkBearer("s3cret", "s3cret")).toBe("unauthorized");
    expect(checkBearer("Bearer s3cret", "s3cret")).toBe("ok");
  });
});

// The third layer: the API never publishes, invites, moves tokens or money,
// deletes, votes or decides a gate. Checked on the source, so a later op
// can't add one quietly.
describe("admin API stays within its limits", () => {
  const SRC = path.join(__dirname, "..");
  const files = [
    "lib/adminOps.ts",
    "lib/adminOpsJobs.ts",
    "lib/adminOpsRules.ts",
    "lib/adminOpsAuth.ts",
    "app/api/admin/ops/route.ts",
    "app/api/admin/ops/jobs/route.ts",
  ].map((f) => ({
    f,
    // Code only: the comments say what the API never does, in those words.
    s: fs.readFileSync(path.join(SRC, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""),
  }));

  const FORBIDDEN = [
    /@\/lib\/tokens\b/,
    /awardTokens|mintCardCompletion|moveKanbanCard|castVote/,
    /decideIdeaGate|decideGate|PhaseGateDecision\.create|phaseGateDecision\.create/,
    /publishProject|unpublish|invite/i,
    /\.delete(Many)?\(/,
    /stripe|GtLedger|gtLedger|tokenLedger/i,
    /removeProject|deleteAccount/,
  ];

  it.each(FORBIDDEN.map((re) => [re.source, re] as const))("no %s", (_name, re) => {
    expect(files.filter(({ s }) => re.test(s)).map(({ f }) => f)).toEqual([]);
  });
});
