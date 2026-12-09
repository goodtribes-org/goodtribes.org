"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { addFieldComment, FieldCommentError, setFieldThreadResolved } from "@/lib/fieldComments";

// Kommentarer på varje fält (#595).

type Result = { ok: true } | { error: string };

async function run(fn: (userId: string) => Promise<unknown>): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "not_logged_in" };
  try {
    await fn(userId);
    return { ok: true };
  } catch (e) {
    if (e instanceof FieldCommentError) return { error: e.code };
    throw e;
  }
}

export async function commentOnField(slug: string, field: string, body: string, parentId?: string | null): Promise<Result> {
  return run(async (userId) => {
    const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, contentLocale: true } });
    if (!project) throw new FieldCommentError("not_found");
    await addFieldComment({ project, field, body, authorId: userId, parentId });
    revalidatePath(`/projects/${slug}`, "layout");
  });
}

export async function resolveFieldThread(slug: string, commentId: string, resolved: boolean): Promise<Result> {
  return run(async (userId) => {
    await setFieldThreadResolved(commentId, userId, resolved);
    revalidatePath(`/projects/${slug}`, "layout");
  });
}
