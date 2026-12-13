// Agentmandat steg 3 (#705, docs/plans/agentmandat.md): what an agent did at
// level "gör och meddela" can be undone by a person for 7 days (Niklas,
// 2026-12-13). Pure rules; lib/agentUndo.ts does the undoing.
//
// An undo is logged as its own AssistantAction with tool "undo:<tool>" and
// the same targetId, so the log stays append-only and needs no new column.

export const UNDO_WINDOW_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

/** The agent tools a person can take back, and what the button says. */
export const UNDOABLE_TOOLS = {
  publish_challenge: "Avpublicera utmaningen",
  make_organisation_visible: "Dölj organisationen igen",
} as const;
export type UndoableTool = keyof typeof UNDOABLE_TOOLS;

export const undoToolName = (tool: string) => `undo:${tool}`;

export function isUndoableTool(tool: string): tool is UndoableTool {
  return Object.prototype.hasOwnProperty.call(UNDOABLE_TOOLS, tool);
}

export type UndoState = "can_undo" | "undone" | "expired" | "not_undoable";

/**
 * Whether one logged action can still be undone. `undoneTargets` holds the
 * targetIds that already have an undo row for that tool, logged after it.
 */
export function undoState(
  action: { tool: string; targetId: string | null; createdAt: Date },
  undone: { tool: string; targetId: string | null; createdAt: Date }[],
  now = new Date(),
): UndoState {
  if (!isUndoableTool(action.tool) || !action.targetId) return "not_undoable";
  const taken = undone.some((u) => u.tool === undoToolName(action.tool) && u.targetId === action.targetId && u.createdAt >= action.createdAt);
  if (taken) return "undone";
  if (now.getTime() - action.createdAt.getTime() > UNDO_WINDOW_DAYS * DAY) return "expired";
  return "can_undo";
}
