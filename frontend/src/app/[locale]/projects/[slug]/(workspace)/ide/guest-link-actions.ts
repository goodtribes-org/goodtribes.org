"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { closeGuestLink, createGuestLink, GuestLinkError } from "@/lib/projectGuests";

// Gästlänken till Drömfasen (#617): leads and site admins share and close it.

type Result = { ok: true } | { error: "not_logged_in" | "not_allowed" | "not_found" };

async function run(slug: string, fn: (projectId: string, userId: string) => Promise<unknown>): Promise<Result> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "not_logged_in" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return { error: "not_found" };
  try {
    await fn(project.id, userId);
  } catch (e) {
    if (e instanceof GuestLinkError) return { error: e.code };
    throw e;
  }
  revalidatePath(`/projects/${slug}/ide`);
  return { ok: true };
}

export async function shareGuestLink(slug: string): Promise<Result> {
  return run(slug, (projectId, userId) => createGuestLink(projectId, userId));
}

export async function closeGuestLinkAction(slug: string): Promise<Result> {
  return run(slug, (projectId, userId) => closeGuestLink(projectId, userId));
}
