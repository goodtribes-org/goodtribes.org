"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
import { parseNeed } from "@/lib/projectNeedRules";

// Behov med form och tid (#708): a lead (or a site admin) says what kind of
// help the project wants for one of its sought skills, and for how long.
// Adding and removing skills stays on the project's edit page.
export async function saveNeed(
  slug: string,
  skillId: string,
  raw: { form?: unknown; duration?: unknown; note?: unknown },
): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Inte inloggad" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return { error: "Projektet hittades inte" };
  const allowed = (await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(session.user.id));
  if (!allowed) return { error: "Bara projektets ledare kan ändra vem ni söker" };

  const need = parseNeed(raw);
  const res = await prisma.projectSkill.updateMany({ where: { projectId: project.id, skillId }, data: need });
  if (res.count === 0) return { error: "Kompetensen finns inte längre i projektet" };

  invalidateListCache(PROJECTS_LIST_TAG);
  revalidatePath(`/projects/${slug}`, "layout");
  return { ok: true };
}
