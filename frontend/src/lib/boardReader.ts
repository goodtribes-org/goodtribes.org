import { prisma } from "@/lib/prisma";
import { withoutQuestion } from "@/lib/cardAwaitingRules";
import { canViewDraft } from "@/lib/projectVisibility";

/**
 * What a person may read of a project's board right now: everything in the
 * team, a published project's cards without what they wait for a decision
 * about and without the team's own talk (#1064) outside it, and nothing of a draft, a removed or a hidden project.
 */
async function boardAccess(slug: string, userId: string | null | undefined): Promise<"team" | "public" | null> {
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, removedAt: true, hiddenAt: true } });
  if (!project) return null;
  if (await canViewDraft(project.id, userId)) return "team";
  return project.publishedAt && !project.removedAt && !project.hiddenAt ? "public" : null;
}

export const mayReadBoard = async (slug: string, userId: string | null | undefined) => (await boardAccess(slug, userId)) !== null;

/** A card for someone outside the team: its talk only when the card is their own. */
export function withoutTalk<T extends object>(card: T, userId: string | null | undefined): T {
  if (!("comments" in card)) return card;
  const mine = !!userId && (card as { assigneeId?: string | null }).assigneeId === userId;
  return mine ? card : { ...card, comments: [] };
}

/** A live change as this person may read it, or null. Asked anew for every change: a board can stay open while someone leaves the team or the project is hidden. */
export async function changeFor(slug: string, userId: string | null | undefined, raw: string): Promise<string | null> {
  const access = await boardAccess(slug, userId);
  if (access !== "public") return access && raw;
  const change = JSON.parse(raw) as { card?: object };
  return JSON.stringify(change.card ? { ...change, card: withoutTalk(withoutQuestion(change.card), userId) } : change);
}
