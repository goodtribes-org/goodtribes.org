// Steg 17 (#565): who a project may be passed on to. Pure, so it's tested on
// its own. A lead passes it to someone already in the project or someone
// who asked to take it over; a site admin may pick anyone but must say why.
export type TransferCheck = { ok: true; byAdmin: boolean } | { ok: false; error: "not_allowed" | "not_member" | "reason_required" | "same_owner" };

export function checkTransfer(p: {
  viewerIsLead: boolean;
  viewerIsAdmin: boolean;
  recipientIsMember: boolean; // a real member, not a follower
  recipientAskedToTakeOver: boolean;
  recipientIsOwner: boolean;
  reason: string | null;
}): TransferCheck {
  if (p.recipientIsOwner) return { ok: false, error: "same_owner" };
  const known = p.recipientIsMember || p.recipientAskedToTakeOver;
  if (p.viewerIsLead && known) return { ok: true, byAdmin: false };
  if (p.viewerIsAdmin) return p.reason ? { ok: true, byAdmin: true } : { ok: false, error: "reason_required" };
  return { ok: false, error: p.viewerIsLead ? "not_member" : "not_allowed" };
}
