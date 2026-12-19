"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditProjectContent, isRealMember } from "@/lib/authz";
import { confirmFieldAsFounder } from "@/lib/fieldProvenance";
import { sameShownText } from "@/lib/dreamConfirm";

// "Ja, det stämmer" on Hem (#766, #767): confirms exactly the version of
// Syfte the person was shown. If the text changed meanwhile (another tab,
// a teammate), nothing is confirmed and the new text is asked about instead.
// Membership and the right to edit are checked again here.
export async function confirmDreamPurpose(slug: string, shown: string): Promise<{ ok: true } | { changed: true } | { error: "forbidden" | "not_found" }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "forbidden" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, leanCanvas: { select: { purpose: true } } } });
  if (!project) return { error: "not_found" };
  if (!(await isRealMember(project.id, userId)) || !(await canEditProjectContent(project.id, userId))) return { error: "forbidden" };
  // A founder alone confirms the first box; if someone joined after the
  // question was shown, the team confirms together instead (L3b).
  const teamSize = await prisma.projectMember.count({ where: { projectId: project.id, role: { not: "FOLLOWER" } } });
  if (teamSize > 1) return { error: "forbidden" };
  if (!sameShownText(project.leanCanvas?.purpose, shown)) return { changed: true };
  // Antagande, bekräftat (Niklas, 19 Dec): a yes from the founder does not make it known.
  await confirmFieldAsFounder(project.id, "leanCanvas", "purpose", userId);
  revalidatePath(`/projects/${slug}`, "layout");
  return { ok: true };
}
