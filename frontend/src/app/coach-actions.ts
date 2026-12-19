"use server";

import type { CoachLevel } from "@prisma/client";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { coachTurn, getCoachState, isCoachAvailable, setCoachLevel as saveCoachLevel, type CoachState, type CoachTurnResult } from "@/lib/coach";
import { lastQuestion, pickNudge, type NudgeKind } from "@/lib/coachNudge";
import { getYourTribe } from "@/lib/yourTribe";
import { objectionsWaitingFor } from "@/lib/decisions";
import { runCoachAction, type RunCoachActionResult } from "@/lib/coachActions";
import { claimCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";

// Coachen (#367, in the corner since #377). The person is always taken from
// the session, never from the client.

const LEVELS: CoachLevel[] = ["OFF", "CALM", "DIRECT", "PUSHY"];
const LOCALES = ["sv", "en"];
const loc = (locale: string) => (LOCALES.includes(locale) ? locale : "sv");

async function me(): Promise<string | null> {
  return (await auth())?.user?.id ?? null;
}

export async function loadCoach(): Promise<CoachState | null> {
  const userId = await me();
  return userId ? getCoachState(userId) : null;
}

/** The coach opened: it may take the initiative if it's been a while (never on Av). */
export async function openCoach(locale: string, path?: string | null, cardId?: string | null): Promise<CoachTurnResult> {
  const userId = await me();
  if (!userId) return { ok: false, reason: "unavailable" };
  return coachTurn(userId, null, loc(locale), path ?? null, cardId ?? null);
}

export async function sendToCoach(text: string, locale: string, path?: string | null, cardId?: string | null): Promise<CoachTurnResult> {
  const userId = await me();
  if (!userId || typeof text !== "string") return { ok: false, reason: "unavailable" };
  return coachTurn(userId, text, loc(locale), path ?? null, cardId ?? null);
}

/** The person pressed a button under the coach's reply (#385). Runs through
 *  the board's own paths (lib/coachActions.ts) and returns the fresh state. */
export async function pressCoachAction(messageId: string, index: number): Promise<{ ok: true; state: CoachState } | Extract<RunCoachActionResult, { ok: false }>> {
  const userId = await me();
  if (!userId || typeof messageId !== "string" || typeof index !== "number") return { ok: false, reason: "not_allowed" };
  const res = await runCoachAction(userId, messageId, index, claimCard);
  if (!res.ok) return res;
  return { ok: true, state: await getCoachState(userId) };
}

export async function changeCoachLevel(level: CoachLevel): Promise<CoachState | null> {
  const userId = await me();
  if (!userId || !LEVELS.includes(level)) return null;
  await saveCoachLevel(userId, level);
  return getCoachState(userId);
}

// question/replies: when the coach is waiting for an answer, what it asked and
// the quick replies under it, so a page can show them where the person is.
export type CoachCorner = { available: boolean; level: CoachLevel; nudge: { id: string; kind: NudgeKind; text: string; href?: string; doItHref?: string; question?: string; replies?: string[] } | null };

/** What the corner button shows: whether the coach is there, and its one
 *  sentence (rules over your own data — no model call, costs nothing). */
export async function loadCoachCorner(locale: string): Promise<CoachCorner | null> {
  const userId = await me();
  if (!userId) return null;
  const [available, user] = await Promise.all([isCoachAvailable(userId), prisma.user.findUnique({ where: { id: userId }, select: { coachLevel: true } })]);
  const level = user?.coachLevel ?? "CALM";
  if (!available || level === "OFF") return { available, level, nudge: null };

  const now = Date.now();
  const [tribe, promises, lastCoach, lastUser, t, tStep, objections] = await Promise.all([
    getYourTribe(userId, now, { lastEvents: false }),
    prisma.coachPromise.findMany({ where: { userId, doneAt: null }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, text: true, dueAt: true } }),
    prisma.coachMessage.findFirst({ where: { userId, role: "COACH" }, orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true, body: true, quickReplies: true } }),
    prisma.coachMessage.findFirst({ where: { userId, role: "USER" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    getTranslations({ locale: loc(locale), namespace: "CoachNudge" }),
    getTranslations({ locale: loc(locale), namespace: "ProjectPhaseChecklist" }),
    objectionsWaitingFor(userId),
  ]);
  const unansweredCoach = lastCoach && (!lastUser || lastUser.createdAt < lastCoach.createdAt) ? lastCoach : null;
  const nudge = pickNudge({ level, todos: tribe.todos, pulse: tribe.pulse, promises, unansweredCoach, objections, now });
  if (!nudge) return { available, level, nudge: null };
  const values = { ...nudge.values };
  if (values.step) values.step = tStep.has(values.step) ? tStep(values.step) : values.step;
  if ((nudge.key === "joinRequest" || nudge.key === "objection") && !values.name) values.name = t("someone");
  const asked = nudge.key === "coachWaiting" && lastCoach ? { question: lastQuestion(lastCoach.body) || undefined, replies: lastCoach.quickReplies.slice(0, 3) } : {};
  return { available, level, nudge: { id: nudge.id, kind: nudge.kind, text: t(nudge.key as never, values as never), href: nudge.href, doItHref: nudge.doItHref, ...asked } };
}
