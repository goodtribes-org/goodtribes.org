"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { createNotification } from "@/lib/notify";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { RECOMMENDATION_MAX, sharedProjects } from "@/lib/recommendations";

// The profile's own words (PRD 4i). "Looking for" and lessons are the
// person's own; a recommendation is the author's, but the recipient decides
// whether it shows.

async function me() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new Error("Unauthorized");
  return { userId, name: session.user?.name ?? null };
}

export async function setLookingFor(text: string) {
  const { userId } = await me();
  const lookingFor = text.trim().slice(0, 140) || null;
  await prisma.user.update({ where: { id: userId }, data: { lookingFor } });
  revalidatePath(`/members/${userId}`);
}

export async function setLesson(projectSlug: string, text: string) {
  const { userId } = await me();
  const lesson = text.trim().slice(0, 500) || null;
  await prisma.projectMember.updateMany({ where: { userId, project: { slug: projectSlug } }, data: { lesson } });
  revalidatePath(`/members/${userId}`);
}

export async function writeRecommendation(recipientId: string, projectId: string, text: string) {
  const { userId, name } = await me();
  const body = text.trim().slice(0, RECOMMENDATION_MAX);
  if (!body) return { error: "empty" as const };
  if (!(await sharedProjects(userId, recipientId)).some((p) => p.id === projectId)) return { error: "notShared" as const };
  const existing = await prisma.recommendation.findUnique({
    where: { authorId_recipientId_projectId: { authorId: userId, recipientId, projectId } },
    select: { id: true },
  });
  await prisma.recommendation.upsert({
    where: { authorId_recipientId_projectId: { authorId: userId, recipientId, projectId } },
    create: { authorId: userId, recipientId, projectId, text: body },
    update: { text: body },
  });
  if (!existing) {
    const t = await getTranslations({ locale: routing.defaultLocale, namespace: "Recommendations" });
    await createNotification({
      userId: recipientId,
      type: "recommendation",
      title: t("notificationTitle", { name: name ?? t("someone") }),
      body: t("notificationBody"),
      url: `/members/${recipientId}#rekommendationer`,
    });
  }
  revalidatePath(`/members/${recipientId}`);
  return { ok: true as const };
}

// Only the recipient shows or hides; only the author deletes.
export async function setRecommendationHidden(id: string, hidden: boolean) {
  const { userId } = await me();
  await prisma.recommendation.updateMany({ where: { id, recipientId: userId }, data: { hiddenAt: hidden ? new Date() : null } });
  revalidatePath(`/members/${userId}`);
}

export async function deleteRecommendation(id: string) {
  const { userId } = await me();
  const r = await prisma.recommendation.findFirst({ where: { id, authorId: userId }, select: { recipientId: true } });
  if (!r) return;
  await prisma.recommendation.delete({ where: { id } });
  revalidatePath(`/members/${r.recipientId}`);
}
