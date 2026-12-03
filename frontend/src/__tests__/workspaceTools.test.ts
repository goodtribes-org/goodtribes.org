import { activeWorkspaceTools, isWorkspaceTool, toggleWorkspaceTool } from "@/lib/workspaceTools";

describe("workspaceTools (#390)", () => {
  it("accepts only known keys", () => {
    expect(isWorkspaceTool("ekonomi")).toBe(true);
    expect(isWorkspaceTool("handelser")).toBe(true);
    expect(isWorkspaceTool("tokens")).toBe(false);
    expect(isWorkspaceTool("")).toBe(false);
  });

  it("cleans the stored list: unknown keys and duplicates dropped, fixed order", () => {
    expect(activeWorkspaceTools(["handelser", "gammal", "ekonomi", "handelser"])).toEqual(["ekonomi", "handelser"]);
    expect(activeWorkspaceTools(null)).toEqual([]);
  });

  it("turns one tool on or off without touching the others", () => {
    expect(toggleWorkspaceTool([], "handelser", true)).toEqual(["handelser"]);
    expect(toggleWorkspaceTool(["handelser"], "ekonomi", true)).toEqual(["ekonomi", "handelser"]);
    expect(toggleWorkspaceTool(["ekonomi", "handelser"], "ekonomi", false)).toEqual(["handelser"]);
    expect(toggleWorkspaceTool(["ekonomi"], "ekonomi", true)).toEqual(["ekonomi"]);
    expect(toggleWorkspaceTool(["okänd"], "ekonomi", false)).toEqual([]);
  });
});
