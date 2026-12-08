// Steg 16 (#569): what happens to a project its owner leaves when they delete
// their account. Pure, so it's tested on its own.
export type Successor = { userId: string; tokens: number; joinedAt: Date };

export type OwnedProjectFate =
  | { kind: "transfer"; toUserId: string }
  | { kind: "delete" } // a draft nobody else worked in (steg 15's rule)
  | { kind: "abandon" }; // nobody left to take it: it looks for a new owner

/** The member with the most Tribe Tokens takes over; on a tie, who joined first. */
export function pickSuccessor(candidates: Successor[]): string | null {
  const sorted = [...candidates].sort((a, b) => b.tokens - a.tokens || a.joinedAt.getTime() - b.joinedAt.getTime());
  return sorted[0]?.userId ?? null;
}

export function ownedProjectFate(p: { candidates: Successor[]; isDraft: boolean; hasTokenHistory: boolean }): OwnedProjectFate {
  const next = pickSuccessor(p.candidates);
  if (next) return { kind: "transfer", toUserId: next };
  if (p.isDraft && !p.hasTokenHistory) return { kind: "delete" };
  return { kind: "abandon" };
}

export const DELETED_NAME = "Raderat konto";
export const deletedEmail = (userId: string) => `deleted-${userId}@deleted.invalid`;
