"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";

// Förebild (#481): a lead lets others start from this project's shape. Only
// a published project can be a model; switching it off doesn't touch the
// projects already started from it (they keep "Startade från …").
export async function setModelAllowed(slug: string, allowed: boolean): Promise<{ ok: true } | { error: "forbidden" | "notPublished" }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "forbidden" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, hiddenAt: true } });
  if (!project) return { error: "forbidden" };
  if (!((await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId)))) return { error: "forbidden" };
  if (allowed && (!project.publishedAt || project.hiddenAt)) return { error: "notPublished" };
  await prisma.project.update({ where: { id: project.id }, data: { modelAllowedAt: allowed ? new Date() : null } });
  revalidatePath(`/projects/${slug}`);
  revalidatePath(`/projects/${slug}/edit`);
  return { ok: true };
}
