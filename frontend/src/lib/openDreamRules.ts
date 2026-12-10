import type { ProjectPhase } from "@prisma/client";

// Öppen för hjälp (#619, epic #621), the pure part. A dream shared with
// "Någon annan får driva det" is a project in the Dröm phase that anyone can
// see, comment on and offer to take over. It replaced Idéflödet's Idea
// (#620).

// Open dreams nobody else has joined, per person (Niklas, 2026-12-10). They
// don't count against MAX_DRAFTS; this keeps someone from filling the feed.
export const MAX_OPEN_DREAMS = 10;

const DREAM_PHASES: readonly ProjectPhase[] = ["IDEA", "SPRINT"];

export function isDreamPhase(phase: ProjectPhase): boolean {
  return DREAM_PHASES.includes(phase);
}

// Open for help right now: marked, public and still in the Dröm phase. A
// project that moves on keeps the mark (history), but isn't listed or opened
// to outside comments any more.
export function isOpenDream(p: {
  openForHelpAt: Date | null;
  publishedAt: Date | null;
  removedAt?: Date | null;
  hiddenAt?: Date | null;
  phase: ProjectPhase;
}): boolean {
  return !!p.openForHelpAt && !!p.publishedAt && !p.removedAt && !p.hiddenAt && isDreamPhase(p.phase);
}

export type OpenForHelpError = "not_lead" | "not_published" | "not_dream_phase" | "removed";

// Who may switch "Öppen för hjälp" on or off: a lead or site admin, while the
// project is public and in the Dröm phase. Switching off is always allowed
// for a lead (so a project can close itself even after it moved on).
export function checkOpenForHelp(input: {
  isLead: boolean;
  open: boolean;
  published: boolean;
  removed: boolean;
  phase: ProjectPhase;
}): OpenForHelpError | null {
  if (!input.isLead) return "not_lead";
  if (!input.open) return null;
  if (input.removed) return "removed";
  if (!input.published) return "not_published";
  if (!isDreamPhase(input.phase)) return "not_dream_phase";
  return null;
}

// The open-dream mark Drömguiden leaves in a DreamConversation's state, so
// Drömsamtalet's chain (createProjectFromDream) makes the project open too.
export function parseOpenDream(state: unknown): { challengeId: string | null; fundingCallId: string | null } | null {
  const raw = (state as { openDream?: unknown } | null)?.openDream;
  if (!raw || typeof raw !== "object") return null;
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  const r = raw as { challengeId?: unknown; fundingCallId?: unknown };
  return { challengeId: str(r.challengeId), fundingCallId: str(r.fundingCallId) };
}
