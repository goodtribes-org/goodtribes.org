"use server";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canEditProjectContent, isRealMember } from "@/lib/authz";
import { LEAN_CANVAS_FIELDS, type LeanCanvasField } from "./fields";
import { saveLeanCanvasField } from "@/lib/projectTextSave";
import { asksRethink, boxBefore } from "@/lib/rethinks";

export async function updateLeanCanvasBlock(
  projectSlug: string,
  field: LeanCanvasField,
  formData: FormData
): Promise<{ askRethink?: boolean; newer?: string } | undefined> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!LEAN_CANVAS_FIELDS.includes(field)) return;

  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return;
  if (!(await canEditProjectContent(project.id, session.user.id))) return;

  const value = (formData.get("value") as string | null)?.trim() || null;
  const box = { id: project.id, slug: projectSlug };
  const before = await boxBefore(box, field);
  const newer = await saveLeanCanvasField(projectSlug, project.id, field, value, session.user.id, formData.get("seen"));
  if (newer) return newer;
  // "Har ni tänkt om?" (#1100), only after a real change of what the team stood behind.
  const askRethink = await asksRethink(box, field, before, value, session.user.id);

  // The same fields also show in the customer model, the impact model and
  // the phase overviews.
  revalidatePath(`/projects/${projectSlug}`, "layout");
  return { askRethink };
}

export async function getLeanCanvasHistory(projectSlug: string) {
  await notFoundUnlessVisible(projectSlug, "dreamGuest");
  return prisma.leanCanvasVersion.findMany({
    where: { projectSlug },
    orderBy: { createdAt: "desc" },
    include: { savedBy: { select: { name: true } } },
  });
}

export async function addLeanCanvasComment(projectSlug: string, body: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const trimmed = body.trim();
  if (!trimmed) return { error: "Empty comment" };

  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "Project not found" };
  if (!(await isRealMember(project.id, session.user.id))) return { error: "Not a project member" };

  const comment = await prisma.leanCanvasComment.create({
    data: { projectSlug, authorId: session.user.id, body: trimmed },
    include: { author: { select: { id: true, name: true } } },
  });

  revalidatePath(`/projects/${projectSlug}/lean-canvas`);
  return { comment };
}

export async function deleteLeanCanvasComment(commentId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const comment = await prisma.leanCanvasComment.findUnique({ where: { id: commentId } });
  if (!comment) return { error: "Comment not found" };
  if (comment.authorId !== session.user.id) return { error: "Not authorized" };

  await prisma.leanCanvasComment.delete({ where: { id: commentId } });
  revalidatePath(`/projects/${comment.projectSlug}/lean-canvas`);
  return { ok: true };
}
