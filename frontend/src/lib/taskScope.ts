// "Alla", "Mina" and "Lediga" on Arbetet → Uppgifter (#840; Codex and
// Claude's recommendation, Niklas "Ja, bygg den", 2026-12-20). Pure, so the
// board and the list agree, and so it can be tested.
//
// Mina: open cards (not Done) the person is responsible for.
// Lediga: open cards nobody is responsible for that the person may take —
//   a real member any such card in Önskelistan or Att göra (the same rule as
//   "Jag börjar" in a step's task list, StepCards' canStart), someone outside
//   the team, signed in or not, only the ones opened to everyone
//   (openToPublic, the same as Första uppgifter).
import { isForOthers } from "@/lib/microTask";

export type TaskScope = "all" | "mine" | "free";

export type ScopeCard = {
  column: string;
  assigneeId: string | null;
  openToPublic?: boolean;
  title?: string;
  createdById?: string;
};

export const TAKEABLE = ["BACKLOG", "TODO"];
const TAKEABLE_COLUMNS = new Set(TAKEABLE);

export function isMine(card: ScopeCard, me: string | null): boolean {
  return !!me && card.assigneeId === me && card.column !== "DONE";
}

export function isFree(card: ScopeCard, me: string | null, isMember: boolean): boolean {
  if (card.assigneeId || !TAKEABLE_COLUMNS.has(card.column) || isForOthers({ title: card.title, createdById: card.createdById }, me)) return false;
  return (!!me && isMember) || !!card.openToPublic;
}

export function inScope(card: ScopeCard, scope: TaskScope, me: string | null, isMember: boolean): boolean {
  if (scope === "mine") return isMine(card, me);
  if (scope === "free") return isFree(card, me, isMember);
  return true;
}

/**
 * The filter a visit starts with (Niklas, 2026-12-20: "Tavla med Alla"):
 * the team starts at Alla — the project's Arbetet is for the shared work,
 * and Mitt GoodTribes shows each person their own. Someone from outside who
 * came to help starts at Lediga when there's something they may take. A
 * direct link (?card=) or an explicit step filter (?steg=) always starts at
 * Alla, so the start filter never hides what the link points to. Chosen
 * once per visit, never saved. "Se lediga uppgifter" (?visa=lediga, #1000)
 * asks for Lediga outright. guests: someone not signed in starts like anyone
 * else from outside (#1073); without it they have no filters to change.
 */
export function startScope(cards: ScopeCard[], me: string | null, isMember: boolean, opts: { directLink?: boolean; free?: boolean; guests?: boolean } = {}): TaskScope {
  const chooses = !!me || !!opts.guests;
  if (opts.free && chooses) return "free";
  if (opts.directLink || !chooses || isMember) return "all";
  return cards.some((c) => isFree(c, me, false)) ? "free" : "all";
}
