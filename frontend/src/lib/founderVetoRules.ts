// Grundarens veto (#917, Niklas 2026-12-22). Pure rules, no database.
//
// The founder (Project.ownerId) chooses at the start how much they may push a
// decision through against a vote: never, while they hold more than half of
// the project's voting Tribe Tokens (the default), or always. Nobody judges
// motives: the choice is shown to everyone, so whoever joins knows what
// holds. It can only be loosened later, never tightened, except in a draft
// nobody else has joined yet. A team that can't live with it can fork.

export const FOUNDER_VETO_MODES = ["NONE", "WHILE_MAJORITY", "ALWAYS"] as const;
export type FounderVetoMode = (typeof FOUNDER_VETO_MODES)[number];
export const DEFAULT_FOUNDER_VETO: FounderVetoMode = "WHILE_MAJORITY";

const RANK: Record<FounderVetoMode, number> = { NONE: 0, WHILE_MAJORITY: 1, ALWAYS: 2 };

export function isFounderVetoMode(value: unknown): value is FounderVetoMode {
  return typeof value === "string" && (FOUNDER_VETO_MODES as readonly string[]).includes(value);
}

export type VetoChangeContext = {
  /** The project is still a draft (Project.publishedAt is null). */
  isDraft: boolean;
  /** Someone other than the founder has joined as a real member. */
  othersJoined: boolean;
};

/** Whether the founder may change their veto from one mode to another. */
export function mayChangeVeto(from: FounderVetoMode, to: FounderVetoMode, ctx: VetoChangeContext): boolean {
  if (from === to) return false;
  // Before anyone else has a stake, the founder is still choosing.
  if (ctx.isDraft && !ctx.othersJoined) return true;
  return RANK[to] < RANK[from];
}

/** The modes the founder can choose from now (the current one included). */
export function vetoChoices(current: FounderVetoMode, ctx: VetoChangeContext): FounderVetoMode[] {
  return FOUNDER_VETO_MODES.filter((m) => m === current || mayChangeVeto(current, m, ctx));
}

/**
 * Whether the veto holds right now. WHILE_MAJORITY holds while the founder
 * has more than half of the voting tokens; with no tokens at all there is
 * nothing to weigh, and the founder has done the most by default.
 */
export function vetoHolds(mode: FounderVetoMode, founderTokens: number, totalTokens: number): boolean {
  if (mode === "NONE") return false;
  if (mode === "ALWAYS") return true;
  if (totalTokens <= 0) return true;
  return Math.max(0, founderTokens) * 2 > totalTokens;
}

export const VETO_REASON_MAX = 1000;

export type VetoCheck =
  | { ok: true }
  | { ok: false; reason: "not_founder" | "no_veto" | "no_vote" | "already" | "empty" };

/** Whether this person may push this decision through now. */
export function checkVeto(input: {
  isFounder: boolean;
  mode: FounderVetoMode;
  founderTokens: number;
  totalTokens: number;
  /** The decision went to a vote (open or closed). */
  hasVote: boolean;
  alreadyVetoed: boolean;
  reason: string;
}): VetoCheck {
  if (!input.isFounder) return { ok: false, reason: "not_founder" };
  if (!vetoHolds(input.mode, input.founderTokens, input.totalTokens)) return { ok: false, reason: "no_veto" };
  if (!input.hasVote) return { ok: false, reason: "no_vote" };
  if (input.alreadyVetoed) return { ok: false, reason: "already" };
  if (!input.reason.trim()) return { ok: false, reason: "empty" };
  return { ok: true };
}
