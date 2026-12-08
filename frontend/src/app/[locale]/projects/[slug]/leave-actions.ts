"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { redirect } from "next/navigation";
import { isLastFounder } from "@/lib/authz";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
import { revalidatePath } from "next/cache";
import { restoreProject, takeProjectAway } from "@/lib/projectRemoval";


export async function leaveProject(projectId: string): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) return;

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: session.user.id } },
  });
  if (!membership) return;
  if (await isLastFounder(projectId, session.user.id)) return;

  await prisma.projectMember.delete({
    where: { projectId_userId: { projectId, userId: session.user.id } },
  });
  invalidateListCache(PROJECTS_LIST_TAG);

  redirect("/projects");
}

// "Ta bort projektet" (steg 15, #563): a draft nobody else has worked in is
// deleted; anything else is marked removed and can be restored.
export async function deleteProject(slug: string): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) return;

  const res = await takeProjectAway({ slug, userId: session.user.id, byAdmin: false });
  if (!("ok" in res)) return;
  revalidatePath(`/projects/${slug}`);
  redirect(res.outcome === "deleted" ? "/projects" : `/projects/${slug}`);
}

export async function restoreRemovedProject(slug: string): Promise<{ ok: true } | { error: string }> {
  const session = await auth();
  if (!session?.user?.id) return { error: "not_allowed" };
  const res = await restoreProject(slug, session.user.id);
  revalidatePath(`/projects/${slug}`, "layout");
  return res;
}
