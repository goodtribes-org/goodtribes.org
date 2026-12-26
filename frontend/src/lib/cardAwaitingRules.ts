// "Väntar på beslut" (#845): pure rules, so every case Codex asked about can
// be tested without a database (2c658580, c16710dc).
//
// A card can wait for a decision. The answer is a link to something that
// already exists in the same project: an ordinary decision, a gate decision
// or a poll. The card only reports what the source says. It never says
// "rejected" or "needs more", and it never decides anything itself: the
// marker changes no column, done status, tokens or money.

export const AWAITING_NOTE_MAX = 280;

export type AwaitingLinkKind = "decision" | "gate" | "poll";

/** What the linked source says, read fresh from the database each time. */
export type AwaitingLink =
  | {
      kind: "decision" | "gate";
      id: string;
      /** Shown only to someone who may read the decision. */
      title: string;
      openQuestions: number;
      openObjections: number;
      /** The binding vote that objections started, if any. */
      poll: { id: string; status: "open" | "closed" } | null;
      href: string;
    }
  | { kind: "poll"; id: string; title: string; status: "open" | "closed"; href: string };

export type AwaitingState =
  | { state: "none" }
  /** No link during this wait: "Väntar på underlag". */
  | { state: "waiting" }
  /** A link was set during this wait and has since vanished. Neither yes nor no. */
  | { state: "link_gone" }
  /** The linked vote, or the vote the linked decision started, is still open. */
  | { state: "vote_open"; link: AwaitingLink }
  /** A link exists and no linked vote is open: "Svar finns". */
  | { state: "answered"; link: AwaitingLink; openQuestion: boolean; objection: boolean; voteClosed: boolean };

export type AwaitingCardFields = {
  awaitingDecisionAt: Date | string | null;
  awaitingLinkedAt: Date | string | null;
};

function voteOf(link: AwaitingLink): { status: "open" | "closed" } | null {
  return link.kind === "poll" ? { status: link.status } : link.poll;
}

/** The card's state, from its fields and the (already loaded) link, if any. */
export function awaitingState(card: AwaitingCardFields, link: AwaitingLink | null): AwaitingState {
  if (!card.awaitingDecisionAt) return { state: "none" };
  if (!link) return card.awaitingLinkedAt ? { state: "link_gone" } : { state: "waiting" };
  const vote = voteOf(link);
  if (vote?.status === "open") return { state: "vote_open", link };
  return {
    state: "answered",
    link,
    openQuestion: link.kind !== "poll" && link.openQuestions > 0,
    objection: link.kind !== "poll" && link.openObjections > 0,
    voteClosed: vote?.status === "closed",
  };
}

/** Is there an answer to read? Only then does the question leave the leads. */
export function hasAnswer(state: AwaitingState): boolean {
  return state.state === "answered";
}

/**
 * Who sees the card in Väntar på mig:
 * - a lead (not the one who asked) while there is no answer yet,
 * - the one who asked, once there is an answer, until they clear the marker.
 */
export function waitingRoleFor(
  state: AwaitingState,
  viewer: { userId: string; isLead: boolean },
  markedById: string | null,
): "lead" | "marker" | null {
  if (state.state === "none") return null;
  const isMarker = !!markedById && viewer.userId === markedById;
  if (hasAnswer(state)) return isMarker ? "marker" : null;
  return viewer.isLead && !isMarker ? "lead" : null;
}

/** The three link columns for a link, the others cleared (the CHECK allows one). */
export function linkColumns(link: { kind: AwaitingLinkKind; id: string } | null): {
  awaitingDecisionId: string | null;
  awaitingGateDecisionId: string | null;
  awaitingPollId: string | null;
} {
  return {
    awaitingDecisionId: link?.kind === "decision" ? link.id : null,
    awaitingGateDecisionId: link?.kind === "gate" ? link.id : null,
    awaitingPollId: link?.kind === "poll" ? link.id : null,
  };
}

/**
 * Fields written when someone marks a card. Marking a card that isn't waiting
 * starts a new wait: no link and no "was set" mark from an earlier wait ever
 * follow along (Codex, c16710dc). Rewording the question of an ongoing wait
 * keeps its link but moves its time, so older views can't act on it.
 */
export function markFields(
  card: AwaitingCardFields & { awaitingDecisionNote: string | null },
  userId: string,
  note: string | null,
  now: Date,
): Record<string, unknown> {
  const clean = note?.trim().slice(0, AWAITING_NOTE_MAX) || null;
  if (card.awaitingDecisionAt) {
    // A reworded question is a new version of the wait: its time moves, so
    // every older view (a panel, "Nytt beslut") that saw the old words is
    // refused instead of answering a question nobody asked (Codex, ae6b33cb).
    // The link stays: rewording is not a new question.
    return clean === (card.awaitingDecisionNote ?? null) ? {} : { awaitingDecisionNote: clean, awaitingDecisionAt: now };
  }
  return {
    awaitingDecisionAt: now,
    awaitingDecisionById: userId,
    awaitingDecisionNote: clean,
    ...linkColumns(null),
    awaitingLinkedAt: null,
  };
}

/** Fields written when the marker is taken away: the wait ends for everyone. */
export function clearFields(): Record<string, null> {
  return {
    awaitingDecisionAt: null,
    awaitingDecisionById: null,
    awaitingDecisionNote: null,
    awaitingDecisionId: null,
    awaitingGateDecisionId: null,
    awaitingPollId: null,
    awaitingLinkedAt: null,
  };
}

/**
 * Fields written when someone links an answer, or removes it by hand. A link
 * removed by a person is not "gone": the wait just has no link again.
 */
export function linkFields(link: { kind: AwaitingLinkKind; id: string } | null, now: Date): Record<string, unknown> {
  return { ...linkColumns(link), awaitingLinkedAt: link ? now : null };
}

/** The card for someone outside the team: that it waits, never what was asked, by whom or where it is being settled. */
export function withoutQuestion<T extends object>(card: T): T {
  const { awaitingDecisionNote: _n, awaitingDecisionById: _b, awaitingDecisionId: _d, awaitingGateDecisionId: _g, awaitingPollId: _p, awaitingLinkedAt: _l, ...rest } = card as T & Record<string, unknown>;
  return rest as unknown as T;
}
