"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getProjectRole, isSiteAdmin } from "@/lib/authz";
import { guardSocialAction } from "@/lib/socialActionGuard";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { createNotification } from "@/lib/notify";
import { COMMENT_TARGET, MAX_COMMENT_LENGTH, REPLY_TARGET, projectLeadIds } from "@/lib/projectConversation";

type Result = { ok: true } | { error: string };

// A comment or a reply on a project's Kommentarer page (#386). Anyone
// logged in may write, on a published project; on a draft only those who
// can see it (members, site admins). Replies are one level deep.
export async function addProjectComment(slug: string, body: string, parentId: string | null): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "login" };
  const text = body.trim();
  if (!text) return { error: "empty" };
  if (text.length > MAX_COMMENT_LENGTH) return { error: "tooLong" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, title: true, publishedAt: true, hiddenAt: true } });
  if (!project) return { error: "notFound" };
  if (!project.publishedAt || project.hiddenAt) {
    const role = await getProjectRole(project.id, userId);
    if (!role && !(await isSiteAdmin(userId))) return { error: "notFound" };
  }

  const guard = await guardSocialAction(userId, "comment");
  if (!guard.ok) return { error: guard.error };

  let parentAuthorId: string | null = null;
  if (parentId) {
    const parent = await prisma.feedComment.findUnique({ where: { id: parentId }, select: { targetType: true, targetId: true, hiddenAt: true, authorId: true } });
    if (!parent || parent.targetType !== COMMENT_TARGET || parent.targetId !== project.id || parent.hiddenAt) return { error: "notFound" };
    parentAuthorId = parent.authorId;
  }

  const comment = await prisma.feedComment.create({
    data: { authorId: userId, targetType: parentId ? REPLY_TARGET : COMMENT_TARGET, targetId: parentId ?? project.id, body: text },
  });
  const url = `/projects/${slug}/kommentarer#c-${parentId ?? comment.id}`;
  await runProactiveModeration({ targetType: "FeedComment", targetId: comment.id, authorId: userId, text, url });

  // The team hears about every new comment; whoever wrote a comment hears
  // about the replies to it. Never yourself.
  const name = session.user?.name ?? "Någon";
  const notify = new Set<string>(parentId ? [parentAuthorId!] : await projectLeadIds(project.id));
  notify.delete(userId);
  for (const to of notify) {
    await createNotification({
      userId: to,
      type: parentId ? "project_comment_reply" : "project_comment",
      title: parentId ? `${name} svarade på din kommentar om ${project.title}` : `${name} kommenterade ${project.title}`,
      body: text.slice(0, 140),
      url,
    });
  }

  revalidatePath(`/projects/${slug}/kommentarer`);
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}
