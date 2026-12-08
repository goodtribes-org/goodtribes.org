"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { requireSiteAdmin } from "@/lib/authz";
import { deleteDocument, indexDocuments } from "@/lib/meili";
import { hideTarget, unhideTarget } from "@/lib/contentModeration";
import { restoreProject, takeProjectAway } from "@/lib/projectRemoval";

export async function setProjectHidden(slug: string, hidden: boolean) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Forbidden");
  await requireSiteAdmin(session.user.id);

  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) return;

  if (hidden) {
    await hideTarget("Project", project.id, { hiddenById: session.user.id, hiddenReason: "ADMIN_ACTION" });
    void deleteDocument("projects", `project-${slug}`);
    void deleteDocument("projects", `project-${slug}__en`);
  } else {
    await unhideTarget("Project", project.id);
    // A draft (#226) stays out of search until it's published.
    if (project.publishedAt) void indexDocuments("projects", [{
      id: `project-${slug}`,
      type: "project",
      title: project.title,
      description: project.description ?? "",
      url: `/projects/${slug}`,
      phase: project.phase,
      sdgGoals: project.sdgGoals,
      locale: "sv",
    }]);
  }
  revalidatePath("/site-admin/projects");
  revalidatePath(`/projects/${slug}`);
}

// Steg 15 (#563): a site admin takes a project away with a reason; it's
// never deleted from here, so it can always be restored.
export async function deleteProjectAsAdmin(slug: string, reason: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Forbidden");
  await requireSiteAdmin(session.user.id);

  const res = await takeProjectAway({ slug, userId: session.user.id, byAdmin: true, reason });
  revalidatePath("/site-admin/projects");
  return res;
}

export async function restoreProjectAsAdmin(slug: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Forbidden");
  await requireSiteAdmin(session.user.id);
  const res = await restoreProject(slug, session.user.id);
  revalidatePath("/site-admin/projects");
  return res;
}
