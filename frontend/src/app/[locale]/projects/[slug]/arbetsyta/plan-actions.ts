"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isRealMember, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { DECISION_KEY_RE, MAX_DECISION_DATES, parseDay, proposeSchedule, type PlannedDecision } from "@/lib/decisionDates";

// Arbetsytan del 2 (#435): what the path is for (vision, mission, mål) and
// Tidsplanen, dates for the decisions still to take. The team writes both.
// A date anyone sets is a proposal until a lead approves it; a lead changing
// an approved date keeps it approved. Nothing here takes a decision, moves a
// card or touches tokens — dates only say when a decision should be taken.

export type PlanResult = { ok: true } | { ok: false; error: string };

const PURPOSE_FIELDS = ["vision", "mission", "goals"] as const;
export type PurposeField = (typeof PURPOSE_FIELDS)[number];
const PURPOSE_MAX = 2000;

async function memberCtx(slug: string) {
  const userId = (await auth())?.user?.id;
  if (!userId) return null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project || !(await isRealMember(project.id, userId))) return null;
  const isLead = (await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
  return { userId, projectId: project.id, isLead };
}

const done = (slug: string): PlanResult => {
  revalidatePath(`/projects/${slug}/arbetsyta`);
  return { ok: true };
};

/** Save one of vision, mission or goals; an empty text clears it. */
export async function savePurpose(slug: string, field: PurposeField, value: string): Promise<PlanResult> {
  if (!PURPOSE_FIELDS.includes(field)) return { ok: false, error: "bad_field" };
  const ctx = await memberCtx(slug);
  if (!ctx) return { ok: false, error: "not_allowed" };
  const text = value.replace(/\r\n/g, "\n").trim().slice(0, PURPOSE_MAX);
  await prisma.project.update({ where: { id: ctx.projectId }, data: { [field]: text || null } });
  return done(slug);
}

/** Set (or with null, remove) the date for one decision. */
export async function setDecisionDate(slug: string, key: string, day: string | null): Promise<PlanResult> {
  if (!DECISION_KEY_RE.test(key)) return { ok: false, error: "bad_key" };
  const ctx = await memberCtx(slug);
  if (!ctx) return { ok: false, error: "not_allowed" };
  const where = { projectId_key: { projectId: ctx.projectId, key } };
  if (day === null) {
    await prisma.decisionDate.deleteMany({ where: { projectId: ctx.projectId, key } });
    return done(slug);
  }
  const dueOn = parseDay(day);
  if (!dueOn) return { ok: false, error: "bad_date" };
  const existing = await prisma.decisionDate.findUnique({ where, select: { approvedAt: true } });
  if (!existing && (await prisma.decisionDate.count({ where: { projectId: ctx.projectId } })) >= MAX_DECISION_DATES) return { ok: false, error: "too_many" };
  // A member's change is a proposal again; a lead's keeps what was approved.
  const approval = ctx.isLead && existing?.approvedAt ? {} : { approvedAt: null, approvedById: null };
  await prisma.decisionDate.upsert({
    where,
    create: { projectId: ctx.projectId, key, dueOn, setById: ctx.userId },
    update: { dueOn, setById: ctx.userId, ...approval },
  });
  return done(slug);
}

/** Propose dates by rules for every listed decision that has none yet. */
export async function proposeDecisionSchedule(slug: string, items: PlannedDecision[]): Promise<PlanResult> {
  const ctx = await memberCtx(slug);
  if (!ctx) return { ok: false, error: "not_allowed" };
  const rows = await prisma.decisionDate.findMany({ where: { projectId: ctx.projectId }, select: { key: true, dueOn: true } });
  const existing = Object.fromEntries(rows.map((r) => [r.key, r.dueOn.toISOString().slice(0, 10)]));
  const proposal = Object.entries(proposeSchedule(items.slice(0, MAX_DECISION_DATES), existing, new Date()));
  const room = Math.max(0, MAX_DECISION_DATES - rows.length);
  await prisma.decisionDate.createMany({
    data: proposal.slice(0, room).map(([key, day]) => ({ projectId: ctx.projectId, key, dueOn: parseDay(day)!, setById: ctx.userId })),
    skipDuplicates: true,
  });
  return done(slug);
}

/** A lead approves every proposed date: from now on they hold. */
export async function approveDecisionSchedule(slug: string): Promise<PlanResult> {
  const ctx = await memberCtx(slug);
  if (!ctx?.isLead) return { ok: false, error: "not_allowed" };
  await prisma.decisionDate.updateMany({ where: { projectId: ctx.projectId, approvedAt: null }, data: { approvedAt: new Date(), approvedById: ctx.userId } });
  return done(slug);
}

/** Drop the proposed dates that aren't approved yet; approved ones stay. */
export async function discardProposedDates(slug: string): Promise<PlanResult> {
  const ctx = await memberCtx(slug);
  if (!ctx) return { ok: false, error: "not_allowed" };
  await prisma.decisionDate.deleteMany({ where: { projectId: ctx.projectId, approvedAt: null } });
  return done(slug);
}

