// Steg 15 (#563): what "ta bort" does to a project. Pure, so it's tested on
// its own. Only a draft nobody else has worked in may really be deleted;
// everything else is marked removed (hidden, restorable), so other people's
// cards, decisions, wiki and token history never vanish with one click.
export type RemovalOutcome = "delete" | "remove";

export function removalOutcome(p: {
  isDraft: boolean;
  otherMembers: number; // real members besides the owner (agents not counted)
  hasTokenHistory: boolean;
  byAdmin: boolean;
}): RemovalOutcome {
  // A site admin acts on someone else's project: always restorable.
  if (p.byAdmin) return "remove";
  return p.isDraft && p.otherMembers === 0 && !p.hasTokenHistory ? "delete" : "remove";
}

export const REMOVAL_REASON_MAX = 500;

/** A site admin must say why; a reason is trimmed and capped. */
export function cleanReason(reason: string | null | undefined): string | null {
  const r = (reason ?? "").trim().slice(0, REMOVAL_REASON_MAX);
  return r || null;
}
