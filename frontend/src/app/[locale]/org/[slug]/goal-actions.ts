"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { canManageOrgGoals, linkableProjects } from "@/lib/orgGoals";

// Organisation goals (PRD 4g). Only the organisation's owner/admins (and site
// admins) manage them; a goal can only hold projects the organisation started
// or supports — never anyone else's project.

async function orgForGoalEdit(slug: string) {
  const session = await auth();
  const userId = session?.user?.id;
  const org = await prisma.organisation.findUnique({ where: { slug }, select: { id: true, ownerId: true } });
  if (!org || !(await canManageOrgGoals(org, userId))) throw new Error("Forbidden");
  return org;
}

function clean(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim().slice(0, 140);
  const why = String(formData.get("why") ?? "").trim().slice(0, 600) || null;
  const yearRaw = Number(String(formData.get("targetYear") ?? "").trim());
  const targetYear = Number.isInteger(yearRaw) && yearRaw >= 2000 && yearRaw <= 2100 ? yearRaw : null;
  const leadUserId = String(formData.get("leadUserId") ?? "").trim() || null;
  return { title, why, targetYear, leadUserId };
}

// The lead must be someone in the organisation (or its owner).
async function validLead(org: { id: string; ownerId: string }, leadUserId: string | null) {
  if (!leadUserId) return null;
  if (leadUserId === org.ownerId) return leadUserId;
  const m = await prisma.organisationMember.findUnique({ where: { organisationId_userId: { organisationId: org.id, userId: leadUserId } }, select: { userId: true } });
  return m ? leadUserId : null;
}

export async function createGoal(slug: string, formData: FormData) {
  const org = await orgForGoalEdit(slug);
  const data = clean(formData);
  if (!data.title) return;
  const count = await prisma.organisationGoal.count({ where: { organisationId: org.id } });
  await prisma.organisationGoal.create({
    data: { organisationId: org.id, title: data.title, why: data.why, targetYear: data.targetYear, leadUserId: await validLead(org, data.leadUserId), order: count },
  });
  revalidatePath(`/org/${slug}`);
}

export async function updateGoal(slug: string, goalId: string, formData: FormData) {
  const org = await orgForGoalEdit(slug);
  const data = clean(formData);
  if (!data.title) return;
  await prisma.organisationGoal.updateMany({
    where: { id: goalId, organisationId: org.id },
    data: { title: data.title, why: data.why, targetYear: data.targetYear, leadUserId: await validLead(org, data.leadUserId) },
  });
  revalidatePath(`/org/${slug}`);
}

export async function deleteGoal(slug: string, goalId: string) {
  const org = await orgForGoalEdit(slug);
  await prisma.organisationGoal.deleteMany({ where: { id: goalId, organisationId: org.id } });
  revalidatePath(`/org/${slug}`);
}

export async function addProjectToGoal(slug: string, goalId: string, projectId: string) {
  const org = await orgForGoalEdit(slug);
  const goal = await prisma.organisationGoal.findFirst({ where: { id: goalId, organisationId: org.id }, select: { id: true } });
  if (!goal) return;
  if (!(await linkableProjects(org.id)).some((p) => p.id === projectId)) return;
  await prisma.organisationGoalProject.upsert({
    where: { goalId_projectId: { goalId, projectId } },
    create: { goalId, projectId },
    update: {},
  });
  revalidatePath(`/org/${slug}`);
}

export async function removeProjectFromGoal(slug: string, goalId: string, projectId: string) {
  const org = await orgForGoalEdit(slug);
  await prisma.organisationGoalProject.deleteMany({ where: { goalId, projectId, goal: { organisationId: org.id } } });
  revalidatePath(`/org/${slug}`);
}
