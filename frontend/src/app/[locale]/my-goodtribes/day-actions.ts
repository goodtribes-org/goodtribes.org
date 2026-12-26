"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { markCardNeedsHelp, clearCardNeedsHelp } from "@/lib/cardHelp";

// What Min dag (#988) can do with a card of mine. Nothing new: done goes
// through the board's own move (a lead's card lands in Done and pays, anyone
// else's waits in Review), help through the card's own marker. A follower who
// took an open first task may do the same, by the board's rule.
export type DayResult = { ok: true; column?: string } | { ok: false; error: string };

async function mine(cardId: unknown) {
  const userId = (await auth())?.user?.id;
  if (!userId || typeof cardId !== "string") return null;
  const card = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { id: true, projectSlug: true, assigneeId: true, column: true } });
  return card && card.assigneeId === userId ? { userId, card } : null;
}

function refresh(slug: string) {
  revalidatePath("/my-goodtribes");
  revalidatePath(`/projects/${slug}/arbetsyta`);
  revalidatePath(`/projects/${slug}/tasks`);
}

export async function finishMyCard(cardId: string): Promise<DayResult> {
  const m = await mine(cardId);
  // Already handed in or done: a second press never approves anything.
  if (!m || m.card.column === "REVIEW" || m.card.column === "DONE") return { ok: false, error: "gone" };
  const res = await moveKanbanCard(cardId, "DONE", m.userId);
  refresh(m.card.projectSlug);
  if (res && "error" in res && res.error) return { ok: false, error: String(res.error) };
  const after = await prisma.kanbanCard.findUnique({ where: { id: cardId }, select: { column: true } });
  return { ok: true, column: after?.column };
}

export async function askForHelp(cardId: string, help: boolean): Promise<DayResult> {
  const m = await mine(cardId);
  if (!m) return { ok: false, error: "gone" };
  const res = help === true ? await markCardNeedsHelp(cardId, m.userId) : await clearCardNeedsHelp(cardId, m.userId);
  refresh(m.card.projectSlug);
  return "error" in res ? { ok: false, error: res.error } : { ok: true };
}

/** Take something I put off back into the day: only ever my own row. */
export async function bringBack(key: string): Promise<DayResult> {
  const userId = (await auth())?.user?.id;
  if (!userId || typeof key !== "string") return { ok: false, error: "gone" };
  await prisma.todoSnooze.deleteMany({ where: { userId, key } });
  revalidatePath("/my-goodtribes");
  return { ok: true };
}
