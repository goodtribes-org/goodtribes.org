"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { getProjectRole, isLeadRole, isRealMember } from "@/lib/authz";
import { eventInput } from "@/lib/calendarRoomRules";

/** An event or a milestone, added by someone in the project's team. */
export async function saveCalendarEvent(projectSlug: string, formData: FormData): Promise<{ ok: true; day: string | null } | { error: true }> {
  const userId = (await auth())?.user?.id;
  const project = userId ? await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } }) : null;
  if (!userId || !project || !(await isRealMember(project.id, userId))) return { error: true };
  const e = eventInput(formData);
  if (!e) return { error: true };

  if (e.type === "milestone") {
    const milestone = await prisma.milestone.create({ data: { projectId: project.id, title: e.title, description: e.description, dueDate: e.dueDate, createdById: userId } });
    await logActivity(project.id, userId, "milestone_added", { title: milestone.title });
    revalidatePath(`/projects/${projectSlug}/milestones`);
  } else {
    await prisma.calendarEvent.create({ data: { projectSlug, title: e.title, description: e.description, type: e.type, startsAt: e.startsAt, endsAt: e.endsAt, createdById: userId } });
  }
  revalidatePath(`/projects/${projectSlug}/calendar`);
  return { ok: true, day: e.day };
}

export async function createCalendarEvent(projectSlug: string, formData: FormData): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) redirect(`/login`);
  if ("error" in (await saveCalendarEvent(projectSlug, formData))) return;
  redirect(`/projects/${projectSlug}/calendar`);
}

/** The one who added it, or a lead. */
export async function deleteCalendarEvent(id: string): Promise<void> {
  const userId = (await auth())?.user?.id;
  const event = userId && typeof id === "string" ? await prisma.calendarEvent.findUnique({ where: { id }, select: { createdById: true, project: { select: { id: true, slug: true } } } }) : null;
  if (!userId || !event) return;
  const role = await getProjectRole(event.project.id, userId);
  if (!role || role === "FOLLOWER" || (event.createdById !== userId && !isLeadRole(role))) return;
  await prisma.calendarEvent.delete({ where: { id } });
  revalidatePath(`/projects/${event.project.slug}/calendar`);
}
