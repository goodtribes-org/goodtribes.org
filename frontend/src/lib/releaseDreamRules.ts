import type { ProjectPhase } from "@prisma/client";

// "Släpp drömmen" vid Drömfasens grind (#618, epic #621), the pure part.
// A founder who won't drive the dream on lets it go: it stays public, marked
// as looking for someone to drive it (Project.abandonedAt, the same marker as
// "söker ny ägare"), and anyone can ask to take it over or copy it (fork).

// Who takes over is decided by lib/dreamHandoverRules.ts (#667, Niklas
// 2026-12-12): the founder first, then the token holders in turn, then the
// first who asked. It replaced "a site admin may pick after 30 days".

export type ReleaseCheck = { ok: true } | { ok: false; error: "not_founder" | "not_dream_phase" | "not_published" | "already_released" | "removed" };

export function checkRelease(p: {
  isFounder: boolean;
  phase: ProjectPhase;
  published: boolean;
  released: boolean;
  removed: boolean;
}): ReleaseCheck {
  if (!p.isFounder) return { ok: false, error: "not_founder" };
  if (p.removed) return { ok: false, error: "removed" };
  if (p.phase !== "IDEA" && p.phase !== "SPRINT") return { ok: false, error: "not_dream_phase" };
  if (p.released) return { ok: false, error: "already_released" };
  // Nobody can ask to take over a draft they can't see.
  if (!p.published) return { ok: false, error: "not_published" };
  return { ok: true };
}

// The note in the ownership history.
export function releaseReason(note: string | null | undefined): string {
  const extra = note?.trim().slice(0, 500);
  return extra ? `Släppt vid Drömfasens grind: ${extra}` : "Släppt vid Drömfasens grind";
}
