import { prisma } from "@/lib/prisma";
import { isRealMember, isCardClaimant, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { logActivity } from "@/lib/activity";
import { publishToKanban } from "@/lib/redis";

// "Behöver hjälp" (steg 14b, #526): a marker on a card, not a column, so the
// card keeps its place on the board (Niklas, 2026-12-07). Whoever may work on
// the card may mark or unmark it; the project's leads get a notice when it's
// marked. An agent can only suggest it (AgentSuggestion STUCK_CARD); a person
// sets it.

export const HELP_NOTE_MAX = 280;

export type HelpResult = { ok: true } | { error: string };

async function loadCard(cardId: string) {
  return prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { id: true, title: true, projectSlug: true, assigneeId: true, openToPublic: true, column: true, source: true, needsHelpAt: true, project: { select: { id: true, title: true } } },
  });
}

export async function markCardNeedsHelp(cardId: string, userId: string, note?: string | null): Promise<HelpResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "Card not found" };
  if (card.source === "github") return { error: "GitHub cards are read-only" };
  if (card.column === "DONE") return { error: "The card is done" };
  const allowed = (await isRealMember(card.project.id, userId)) || isCardClaimant(card, userId);
  if (!allowed) return { error: "Not a project member" };

  const cleanNote = note?.trim().slice(0, HELP_NOTE_MAX) || null;
  const wasMarked = !!card.needsHelpAt;
  const updated = await prisma.kanbanCard.update({
    where: { id: cardId },
    data: { needsHelpAt: card.needsHelpAt ?? new Date(), needsHelpById: userId, needsHelpNote: cleanNote },
  });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });

  if (!wasMarked) {
    const leads = await prisma.projectMember.findMany({
      where: { projectId: card.project.id, role: { in: [...PROJECT_LEAD_ROLES] }, userId: { not: userId } },
      select: { userId: true },
    });
    for (const lead of leads) {
      await createNotification({
        userId: lead.userId,
        type: "card_needs_help",
        title: `"${card.title}" behöver hjälp`,
        body: cleanNote ?? undefined,
        url: `/projects/${card.projectSlug}/tasks?card=${card.id}`,
      });
    }
    await logActivity(card.project.id, userId, "card_needs_help", { cardId: card.id, title: card.title });
  }
  return { ok: true };
}

export async function clearCardNeedsHelp(cardId: string, userId: string): Promise<HelpResult> {
  const card = await loadCard(cardId);
  if (!card) return { error: "Card not found" };
  const allowed = (await isRealMember(card.project.id, userId)) || isCardClaimant(card, userId);
  if (!allowed) return { error: "Not a project member" };
  if (!card.needsHelpAt) return { ok: true };
  const updated = await prisma.kanbanCard.update({
    where: { id: cardId },
    data: { needsHelpAt: null, needsHelpById: null, needsHelpNote: null },
  });
  publishToKanban(card.projectSlug, { action: "updated", card: updated });
  return { ok: true };
}
