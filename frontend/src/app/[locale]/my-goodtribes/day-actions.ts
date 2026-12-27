"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { handInCard } from "@/lib/handIn";
import { isRemindChoice, isTodoKey, remindAt, remindTodoLater } from "@/lib/remindLater";
import { DAY_BOXES, MAX_GOAL, MAX_STARS, dayOf, type DayBox } from "@/lib/myDayRules";
import { markCardNeedsHelp, clearCardNeedsHelp } from "@/lib/cardHelp";

// What Min dag (#988) can do with a card of mine. Nothing new: done goes
// through the board's own move (a lead's card lands in Done and pays, anyone
// else's waits in Review) with how it went, help through the card's own marker. A follower who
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

export async function finishMyCard(cardId: string, text: string): Promise<DayResult> {
  const m = await mine(cardId);
  // Already handed in or done: a second press never approves anything.
  if (!m || m.card.column === "REVIEW" || m.card.column === "DONE") return { ok: false, error: "gone" };
  const res = await handInCard(cardId, m.userId, text);
  refresh(m.card.projectSlug);
  return res;
}

export async function askForHelp(cardId: string, help: boolean): Promise<DayResult> {
  const m = await mine(cardId);
  if (!m) return { ok: false, error: "gone" };
  const res = help === true ? await markCardNeedsHelp(cardId, m.userId) : await clearCardNeedsHelp(cardId, m.userId);
  refresh(m.card.projectSlug);
  return "error" in res ? { ok: false, error: res.error } : { ok: true };
}

const me = async () => (await auth())?.user?.id;
const GONE: DayResult = { ok: false, error: "gone" };

/** I put it here myself (#1044): nobody is told, and the board is untouched. */
export async function placeInDay(key: string, box: DayBox): Promise<DayResult> {
  const userId = await me();
  if (!userId || !isTodoKey(key) || !DAY_BOXES.includes(box)) return GONE;
  const value = box.toUpperCase() as "NOW";
  await prisma.$transaction([
    // Moved is not put off any more.
    prisma.todoSnooze.deleteMany({ where: { userId, key } }),
    prisma.dayChoice.upsert({ where: { userId_key: { userId, key } }, create: { userId, key, box: value }, update: { box: value } }),
  ]);
  revalidatePath("/my-goodtribes");
  return { ok: true };
}

/** Back to the suggestion: my own moves go, the stars and the goal stay. */
export async function resetMyDay(): Promise<DayResult> {
  const userId = await me();
  if (!userId) return GONE;
  await prisma.dayChoice.deleteMany({ where: { userId } });
  revalidatePath("/my-goodtribes");
  return { ok: true };
}

/** Today's goal and stars. A row from another day is written over. */
export async function saveDayPlan(plan: { goal: string; stars: string[] }): Promise<DayResult> {
  const userId = await me();
  if (!userId || typeof plan?.goal !== "string" || !Array.isArray(plan.stars)) return GONE;
  const stars = [...new Set(plan.stars)];
  if (stars.length > MAX_STARS || !stars.every(isTodoKey)) return GONE;
  const data = { day: dayOf(new Date()), goal: plan.goal.trim().slice(0, MAX_GOAL), stars };
  await prisma.dayPlan.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return { ok: true };
}

/** Out of sight until then. It comes back by the rules, not where I had put it. */
export async function remindMe(key: string, choice: string): Promise<DayResult & { until?: string }> {
  const userId = await me();
  if (!userId || !isTodoKey(key) || !isRemindChoice(choice)) return GONE;
  const until = remindAt(choice, new Date());
  await remindTodoLater(userId, key, until);
  await prisma.dayChoice.deleteMany({ where: { userId, key } });
  revalidatePath("/my-goodtribes");
  return { ok: true, until: until.toISOString() };
}

/** Take something I put off back into the day: only ever my own row. */
export async function bringBack(key: string): Promise<DayResult> {
  const userId = (await auth())?.user?.id;
  if (!userId || typeof key !== "string") return { ok: false, error: "gone" };
  await prisma.todoSnooze.deleteMany({ where: { userId, key } });
  revalidatePath("/my-goodtribes");
  return { ok: true };
}
