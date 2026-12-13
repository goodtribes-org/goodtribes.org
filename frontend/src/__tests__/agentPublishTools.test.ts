import { readFileSync } from "node:fs";
import path from "node:path";
import { toolsFor } from "../lib/assistantToolRules";
import { AGENT_ROLE_KEYS } from "../lib/aiAgents";
import { UNDO_WINDOW_DAYS, undoState, undoToolName } from "../lib/agentUndoRules";

// Agentmandat steg 3 (#705): the communicator publishes ("gör och meddela"),
// a person can undo it for 7 days, and verifying stays with a person.

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.UTC(2026, 11, 13) + days * DAY);

describe("agentmandat steg 3", () => {
  it("only the communicator's key can publish", () => {
    for (const role of AGENT_ROLE_KEYS) {
      const names = toolsFor("SUGGEST", "agent", role).map((t) => t.name);
      expect([role, names.includes("publish_challenge") && names.includes("make_organisation_visible")]).toEqual([role, role === "communications"]);
    }
    expect(toolsFor("SUGGEST", "member").map((t) => t.name)).not.toContain("publish_challenge");
  });

  it("can be undone for 7 days, once", () => {
    const action = { tool: "publish_challenge", targetId: "c1", createdAt: at(0) };
    expect(UNDO_WINDOW_DAYS).toBe(7);
    expect(undoState(action, [], at(6.9))).toBe("can_undo");
    expect(undoState(action, [], at(7.1))).toBe("expired");
    expect(undoState(action, [{ tool: undoToolName("publish_challenge"), targetId: "c1", createdAt: at(1) }], at(2))).toBe("undone");
    // An undo of an earlier publish doesn't count for a later one.
    expect(undoState({ ...action, createdAt: at(3) }, [{ tool: undoToolName("publish_challenge"), targetId: "c1", createdAt: at(1) }], at(4))).toBe("can_undo");
    expect(undoState({ tool: "create_card", targetId: "x", createdAt: at(0) }, [], at(1))).toBe("not_undoable");
  });

  it("never verifies, and the brake stops it", () => {
    const strip = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8").replace(/select: \{[^}]*\}/g, "");
    for (const f of ["lib/agentPublishTools.ts", "lib/agentUndo.ts"]) expect(strip(f)).not.toMatch(/verified:\s*true/);
    const publish = strip("lib/agentPublishTools.ts");
    expect(publish).toMatch(/isBackgroundPaused\(\)/);
    expect(publish).not.toMatch(/\.delete(Many)?\(/);
    // Each published thing tells the key's owner, with the way back.
    expect(publish.match(/url: "\/site-admin\/agent-actions"/g)).toHaveLength(2);
  });
});
