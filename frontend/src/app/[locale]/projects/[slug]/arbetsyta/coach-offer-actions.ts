"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isRealMember, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isCoachAvailable } from "@/lib/coach";
import { runWriteOffer, type WriteKind } from "@/lib/coachOfferRun";
import { DECISION_KEY_RE, MAX_DECISION_DATES, parseDay, proposeSchedule, type PlannedDecision } from "@/lib/decisionDates";

// Coachens erbjudanden (#435 del 3): what happens when a member presses one,
// and undoing it. Only a real member, only with the coach available to them,
// and only ever on the press of a button — the coach never starts on its own.
// It writes documents and proposes dates; it never publishes, sends, decides,
// moves a card or touches tokens.

export type OfferResult = { ok: true; wikiSlug?: string } | { ok: false; error: string };

const WRITE_KINDS: WriteKind[] = ["STEP_DRAFT", "EMAIL", "CALL_FOR_HELP", "DECISION_BRIEF"];

async function memberCtx(slug: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project || !(await isRealMember(project.id, userId))) return null;
  return { userId, userName: session.user?.name ?? null, projectId: project.id };
}

export async function pressCoachOffer(slug: string, input: { kind: string; subject: string; stepKey?: string; request?: string; locale: string }): Promise<OfferResult> {
  const ctx = await memberCtx(slug);
  if (!ctx) return { ok: false, error: "not_allowed" };
  if (!(await isCoachAvailable(ctx.userId))) return { ok: false, error: "unavailable" };
  const kind = input.kind as WriteKind;
  if (!WRITE_KINDS.includes(kind)) return { ok: false, error: "bad_kind" };
  if (kind === "EMAIL" && !input.request?.trim()) return { ok: false, error: "needs_input" };
  const stepKey = input.stepKey && /^[a-z0-9_]{1,64}$/.test(input.stepKey) ? input.stepKey : undefined;
  const res = await runWriteOffer({ projectId: ctx.projectId, slug, userId: ctx.userId, userName: ctx.userName, kind, subject: input.subject, stepKey, request: input.request, locale: input.locale === "en" ? "en" : "sv" });
  revalidatePath(`/projects/${slug}/arbetsyta`);
  return res.ok ? { ok: true, wikiSlug: res.wikiSlug } : { ok: false, error: res.reason };
}

/** The coach proposes a schedule: rules, no model call; the dates stay proposals until a lead approves them. */
export async function coachProposeSchedule(slug: string, items: PlannedDecision[]): Promise<OfferResult> {
  const ctx = await memberCtx(slug);
  if (!ctx) return { ok: false, error: "not_allowed" };
  const rows = await prisma.decisionDate.findMany({ where: { projectId: ctx.projectId }, select: { key: true, dueOn: true } });
  const existing = Object.fromEntries(rows.map((r) => [r.key, r.dueOn.toISOString().slice(0, 10)]));
  const proposal = Object.entries(proposeSchedule(items.filter((i) => DECISION_KEY_RE.test(i.key)).slice(0, MAX_DECISION_DATES), existing, new Date()));
  if (proposal.length === 0) return { ok: false, error: "nothing_to_plan" };
  const room = Math.max(0, MAX_DECISION_DATES - rows.length);
  await prisma.$transaction([
    prisma.decisionDate.createMany({
      data: proposal.slice(0, room).map(([key, day]) => ({ projectId: ctx.projectId, key, dueOn: parseDay(day)!, setById: ctx.userId })),
      skipDuplicates: true,
    }),
    prisma.coachDeed.create({ data: { projectId: ctx.projectId, userId: ctx.userId, kind: "SCHEDULE", subject: String(Math.min(proposal.length, room)) } }),
  ]);
  revalidatePath(`/projects/${slug}/arbetsyta`);
  return { ok: true };
}

/**
 * Undo what the coach did. A document goes only if nobody has edited it
 * since; a schedule's dates go only while they're still proposals. The one
 * who asked, or a lead, may undo.
 */
export async function undoCoachDeed(deedId: string): Promise<OfferResult> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { ok: false, error: "not_allowed" };
  const deed = await prisma.coachDeed.findUnique({
    where: { id: deedId },
    select: { id: true, kind: true, userId: true, undoneAt: true, createdAt: true, projectId: true, project: { select: { slug: true } }, wikiPage: { select: { id: true, updatedById: true } } },
  });
  if (!deed || deed.undoneAt) return { ok: false, error: "not_found" };
  const isLead = (await hasProjectRole(deed.projectId, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
  if (deed.userId !== userId && !isLead) return { ok: false, error: "not_allowed" };
  if (!(await isRealMember(deed.projectId, userId)) && !isLead) return { ok: false, error: "not_allowed" };

  if (deed.kind === "SCHEDULE") {
    // Only the proposed dates set at or after the coach's proposal; an approved date has been decided on.
    const left = await prisma.decisionDate.deleteMany({ where: { projectId: deed.projectId, approvedAt: null, createdAt: { gte: new Date(deed.createdAt.getTime() - 5_000) } } });
    const approved = await prisma.decisionDate.count({ where: { projectId: deed.projectId, approvedAt: { not: null }, createdAt: { gte: new Date(deed.createdAt.getTime() - 5_000) } } });
    if (left.count === 0 && approved > 0) return { ok: false, error: "approved" };
  } else if (deed.wikiPage) {
    if (deed.wikiPage.updatedById) return { ok: false, error: "edited" };
    await prisma.wikiPage.delete({ where: { id: deed.wikiPage.id } });
  }
  await prisma.coachDeed.update({ where: { id: deed.id }, data: { undoneAt: new Date() } });
  revalidatePath(`/projects/${deed.project.slug}/arbetsyta`);
  return { ok: true };
}
