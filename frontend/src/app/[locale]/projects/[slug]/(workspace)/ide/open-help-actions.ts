"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { checkOpenForHelp } from "@/lib/openDreamRules";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";

// "Öppen för hjälp" (#619) on or off, from the Idé page: leads and site admins.
export async function setOpenForHelpAction(slug: string, open: boolean): Promise<{ ok: true } | { error: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "not_logged_in" };
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, phase: true, publishedAt: true, removedAt: true, openForHelpAt: true },
  });
  if (!project) return { error: "not_found" };
  const isLead = (await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
  const error = checkOpenForHelp({ isLead, open, published: !!project.publishedAt, removed: !!project.removedAt, phase: project.phase });
  if (error) return { error };
  if (open !== !!project.openForHelpAt) {
    await prisma.project.update({ where: { id: project.id }, data: { openForHelpAt: open ? new Date() : null } });
  }
  invalidateListCache(PROJECTS_LIST_TAG);
  revalidatePath(`/projects/${slug}`, "layout");
  revalidatePath("/projects");
  return { ok: true };
}
