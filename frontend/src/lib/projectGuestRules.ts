import { randomBytes } from "crypto";
import { PROPOSABLE_DOCUMENTS, parseProposableField, type ProposableEntity } from "@/lib/proposableFields";

// Gästlänken till Drömfasen (#617), the pure part.

// The Dröm phase's pages a guest may open on a draft: the phase page and the
// documents behind it. Interviews stay with the team (they describe real
// people, #276), and so does everything else: board, chat, money.
export const DREAM_GUEST_PAGES = ["ide", "lean-canvas", "customer-model", "market-scan"] as const;

// The documents whose fields a guest may comment on: those of the Dröm phase.
export function isDreamDocument(entity: ProposableEntity): boolean {
  return PROPOSABLE_DOCUMENTS[entity].phase === "IDEA";
}

export function isDreamField(field: string): boolean {
  const target = parseProposableField(field);
  return !!target && isDreamDocument(target.entity);
}

// A guest has access while the link they came through is open.
export function guestHasAccess(guest: { link: { closedAt: Date | null } } | null | undefined): boolean {
  return !!guest && guest.link.closedAt === null;
}

// What someone who opens a link gets.
export type JoinOutcome = "join" | "member" | "closed" | "not_found";

export function joinOutcome(input: {
  link: { closedAt: Date | null } | null;
  isMember: boolean;
}): JoinOutcome {
  if (!input.link) return "not_found";
  // A real member (or site admin) needs no guest row; they go straight in.
  if (input.isMember) return "member";
  if (input.link.closedAt) return "closed";
  return "join";
}

export function newGuestToken(): string {
  return randomBytes(18).toString("base64url");
}
