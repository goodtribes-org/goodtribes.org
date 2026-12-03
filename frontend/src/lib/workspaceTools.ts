// The tiles a project can add to its workspace (#390), beyond the base tiles
// that always show (timeline, todo, forum, chat, calendar, kanban, documents).
// Stored as keys in Project.workspaceTools; only keys listed here are accepted
// on save and shown on read, so a removed tool simply disappears.
export const WORKSPACE_TOOLS = ["ekonomi", "handelser"] as const;
export type WorkspaceTool = (typeof WORKSPACE_TOOLS)[number];

export function isWorkspaceTool(key: string): key is WorkspaceTool {
  return (WORKSPACE_TOOLS as readonly string[]).includes(key);
}

// The stored list, cleaned: known keys only, no duplicates, in WORKSPACE_TOOLS order.
export function activeWorkspaceTools(stored: string[] | null | undefined): WorkspaceTool[] {
  const set = new Set(stored ?? []);
  return WORKSPACE_TOOLS.filter((k) => set.has(k));
}

// The stored list after turning one tool on or off.
export function toggleWorkspaceTool(stored: string[], key: WorkspaceTool, on: boolean): WorkspaceTool[] {
  const active = new Set(activeWorkspaceTools(stored));
  if (on) active.add(key);
  else active.delete(key);
  return WORKSPACE_TOOLS.filter((k) => active.has(k));
}
