import type { FieldKnowledgeStatus, ProjectPhase } from "@prisma/client";

// "Din dröm börjar här" on Hem (#766, Blueprint "Hem" and "Förverkliga"): a
// founder alone in their project confirms the first box, Syfte, themselves.
// A team confirms together (L3b, not decided yet), so it isn't asked there.
export function shouldAskDreamConfirm(p: {
  phase: ProjectPhase;
  purpose: string | null | undefined;
  status: FieldKnowledgeStatus | null | undefined;
  /** Already confirmed by the founder (Antagande, bekräftat). */
  confirmed?: boolean;
  teamSize: number;
  canEdit: boolean;
}): boolean {
  if (p.phase !== "IDEA" && p.phase !== "SPRINT") return false;
  if (!p.canEdit || p.teamSize > 1) return false;
  if (!p.purpose?.trim()) return false;
  return p.status !== "VET" && !p.confirmed;
}

/** The version shown is still the stored one (whitespace at the ends aside). */
export function sameShownText(stored: string | null | undefined, shown: string): boolean {
  return (stored ?? "").trim() === shown.trim() && shown.trim() !== "";
}
