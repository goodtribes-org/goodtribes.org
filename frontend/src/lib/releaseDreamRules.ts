import type { ProjectPhase } from "@prisma/client";

// "Släpp drömmen" vid Drömfasens grind (#618, epic #621), the pure part.
// A founder who won't drive the dream on lets it go: it stays public, marked
// as looking for someone to drive it (Project.abandonedAt, the same marker as
// "söker ny ägare"), and anyone can ask to take it over or copy it (fork).

// Who picks among those who asked (Niklas, 2026-12-10): the founder, as long
// as they're there; after this many days a site admin may pick instead.
export const RELEASE_ADMIN_WAIT_DAYS = 30;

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

// Days left before a site admin may pick; 0 once they may.
export function daysUntilAdminMayPick(releasedAt: Date, now: Date = new Date()): number {
  const ms = releasedAt.getTime() + RELEASE_ADMIN_WAIT_DAYS * 86_400_000 - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 86_400_000);
}

// The note in the ownership history.
export function releaseReason(note: string | null | undefined): string {
  const extra = note?.trim().slice(0, 500);
  return extra ? `Släppt vid Drömfasens grind: ${extra}` : "Släppt vid Drömfasens grind";
}
