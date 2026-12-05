"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { createNotification } from "@/lib/notify";

// Personal mentors (PRD 4i): a sounding board for someone's own way into
// working life. Only for people who have confirmed they are 18 or older —
// mentorship for younger people waits for a protected design (Niklas,
// 2026-12-05). Either side can end it; nothing here moves tokens or money.

type Result = { ok: true } | { error: "login" | "adult" | "notFound" | "self" | "exists" };

export async function requestPersonalMentor(mentorId: string, message: string, confirmAdult: boolean): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "login" };
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { adultConfirmedAt: true, name: true } });
  if (!me?.adultConfirmedAt) {
    if (!confirmAdult) return { error: "adult" };
    await prisma.user.update({ where: { id: userId }, data: { adultConfirmedAt: new Date() } });
  }
  const mentor = await prisma.mentor.findFirst({ where: { id: mentorId, verified: true }, select: { id: true, userId: true } });
  if (!mentor) return { error: "notFound" };
  if (mentor.userId === userId) return { error: "self" };
  const open = await prisma.personalMentorship.findFirst({
    where: { mentorId, menteeId: userId, status: { in: ["PENDING", "ACTIVE"] } },
    select: { id: true },
  });
  if (open) return { error: "exists" };
  await prisma.personalMentorship.create({
    data: { mentorId, menteeId: userId, message: message.trim().slice(0, 1000) || null },
  });
  const t = await getTranslations({ locale: routing.defaultLocale, namespace: "PersonalMentor" });
  await createNotification({
    userId: mentor.userId,
    type: "personal_mentor_request",
    title: t("notifyRequestTitle", { name: me?.name ?? t("someone") }),
    url: "/my-goodtribes?tab=mentor-inbox",
  });
  revalidatePath(`/mentors/${mentor.userId}`);
  return { ok: true };
}

export async function respondPersonalMentor(id: string, accept: boolean) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return;
  const row = await prisma.personalMentorship.findFirst({
    where: { id, status: "PENDING", mentor: { userId } },
    select: { id: true, menteeId: true, mentor: { select: { user: { select: { name: true } } } } },
  });
  if (!row) return;
  await prisma.personalMentorship.update({
    where: { id },
    data: { status: accept ? "ACTIVE" : "DECLINED", respondedAt: new Date() },
  });
  const t = await getTranslations({ locale: routing.defaultLocale, namespace: "PersonalMentor" });
  const name = row.mentor.user.name ?? t("someone");
  await createNotification({
    userId: row.menteeId,
    type: accept ? "personal_mentor_accepted" : "personal_mentor_declined",
    title: accept ? t("notifyAcceptedTitle", { name }) : t("notifyDeclinedTitle", { name }),
    url: "/my-goodtribes?tab=my-way",
  });
  revalidatePath("/my-goodtribes");
}

export async function endPersonalMentorship(id: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return;
  await prisma.personalMentorship.updateMany({
    where: { id, status: { in: ["PENDING", "ACTIVE"] }, OR: [{ menteeId: userId }, { mentor: { userId } }] },
    data: { status: "ENDED", endedAt: new Date() },
  });
  revalidatePath("/my-goodtribes");
}
