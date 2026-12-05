"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

// A member's own choices on their organisation's page (PRD 4h). Only the
// member can make them: the organisation can never show someone's
// contributions, or mark their work as on its time, on their behalf.

async function myMembership(slug: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new Error("Unauthorized");
  const org = await prisma.organisation.findUnique({ where: { slug }, select: { id: true } });
  if (!org) throw new Error("Not found");
  const m = await prisma.organisationMember.findUnique({
    where: { organisationId_userId: { organisationId: org.id, userId } },
    select: { id: true },
  });
  if (!m) throw new Error("Forbidden");
  return { orgId: org.id, userId, membershipId: m.id };
}

export async function setShowOnOrgPage(slug: string, show: boolean) {
  const { membershipId } = await myMembership(slug);
  await prisma.organisationMember.update({ where: { id: membershipId }, data: { showOnPage: show } });
  revalidatePath(`/org/${slug}`);
}

export async function setWorkTime(slug: string, projectId: string, onWorkTime: boolean) {
  const { orgId, userId } = await myMembership(slug);
  const pm = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { id: true, onBehalfOfOrgId: true },
  });
  if (!pm) return;
  if (onWorkTime) {
    await prisma.projectMember.update({ where: { id: pm.id }, data: { onBehalfOfOrgId: orgId } });
  } else if (pm.onBehalfOfOrgId === orgId) {
    await prisma.projectMember.update({ where: { id: pm.id }, data: { onBehalfOfOrgId: null } });
  }
  revalidatePath(`/org/${slug}`);
}
