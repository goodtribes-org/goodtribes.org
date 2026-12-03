"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isRealMember, isSiteAdmin } from "@/lib/authz";
import { isWorkspaceTool, toggleWorkspaceTool } from "@/lib/workspaceTools";

// Add or remove an extra tile on the workspace (#390). Any real member may
// choose (followers and visitors may not); the server checks, not just the UI.
export async function setWorkspaceTool(slug: string, key: string, on: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "not_logged_in" };
  if (!isWorkspaceTool(key)) return { ok: false, error: "unknown_tool" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, workspaceTools: true } });
  if (!project) return { ok: false, error: "not_found" };
  if (!(await isRealMember(project.id, userId)) && !(await isSiteAdmin(userId))) return { ok: false, error: "forbidden" };

  await prisma.project.update({
    where: { id: project.id },
    data: { workspaceTools: toggleWorkspaceTool(project.workspaceTools, key, on) },
  });
  revalidatePath(`/projects/${slug}/arbetsyta`);
  return { ok: true };
}
