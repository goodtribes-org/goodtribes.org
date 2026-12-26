"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isRealMember } from "@/lib/authz";
import { handInCard } from "@/lib/handIn";
import { takeForMany } from "@/lib/forMany";
import { isBlockedCard } from "@/lib/firstTasks";
import { isForOthers, OWN_DREAM } from "@/lib/microTask";
import { updateCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";

// What the path in Arbetsytan (#435) can do with a card. Nothing new: a tick
// goes through the board's own move (a member's card lands in Review for a
// lead, a lead's in Done, which pays) with how it went (lib/handIn.ts), and
// "Ta" through the card editor's own update. The person is always the session's, never the client's.

export type PathResult = { ok: true; column?: string; /** One's own card, when the task is open to several (#1010). */ cardId?: string } | { ok: false; error: string };

async function cardForMember(cardId: string) {
  const userId = (await auth())?.user?.id;
  if (!userId) return { userId: null, card: null };
  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { id: true, projectSlug: true, assigneeId: true, title: true, createdById: true, forMany: true, project: { select: { id: true } } } });
  if (!card?.project || !(await isRealMember(card.project.id, userId))) return { userId, card: null };
  return { userId, card };
}

/** Tick a card: done for a lead, waiting for approval for everyone else. */
export async function finishCard(cardId: string, text: string): Promise<PathResult> {
  const { userId, card } = await cardForMember(cardId);
  if (!userId || !card) return { ok: false, error: "not_allowed" };
  // Only your own card, or a free one (which becomes yours as it's ticked).
  if (card.assigneeId && card.assigneeId !== userId) return { ok: false, error: "not_yours" };
  if (card.forMany) return { ok: false, error: "not_yours" };
  if (!card.assigneeId) {
    const took = await updateCard(cardId, { assigneeId: userId });
    if (took && "error" in took && took.error) return { ok: false, error: String(took.error) };
  }
  const res = await handInCard(cardId, userId, text);
  revalidatePath(`/projects/${card.projectSlug}/arbetsyta`);
  return res;
}

/** Take a free card: you become its assignee. */
export async function takeCard(cardId: string): Promise<PathResult> {
  const { userId, card } = await cardForMember(cardId);
  if (!userId || !card) return { ok: false, error: "not_allowed" };
  if (card.assigneeId) return { ok: false, error: "taken" };
  if (card.forMany) {
    if (isForOthers(card, userId)) return { ok: false, error: OWN_DREAM };
    if (await isBlockedCard(cardId)) return { ok: false, error: "blocked" };
    const own = await takeForMany(cardId, userId);
    revalidatePath(`/projects/${card.projectSlug}/arbetsyta`);
    return own ? { ok: true, cardId: own.cardId } : { ok: false, error: "taken" };
  }
  const res = await updateCard(cardId, { assigneeId: userId });
  revalidatePath(`/projects/${card.projectSlug}/arbetsyta`);
  if (res && "error" in res && res.error) return { ok: false, error: String(res.error) };
  return { ok: true };
}
