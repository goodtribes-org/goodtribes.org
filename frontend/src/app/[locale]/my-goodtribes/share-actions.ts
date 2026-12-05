"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import {
  SHARE_LABEL_MAX, SHARE_LINK_MAX_ACTIVE, hasAnySection, newShareToken, shareLinkExpiry, type ShareSections,
} from "@/lib/profileShare";

// "Dela med en arbetsgivare" (PRD 4i). Only the owner creates and removes
// their links. Removing keeps the row (revokedAt) so the page can say the link
// no longer works instead of guessing.

type Result = { ok: true } | { error: "login" | "label" | "days" | "nothing" | "max" | "notFound" };

export async function createShareLink(input: ShareSections & { label: string; days: number }): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "login" };
  const label = input.label.trim().slice(0, SHARE_LABEL_MAX);
  if (!label) return { error: "label" };
  const expiresAt = shareLinkExpiry(input.days);
  if (!expiresAt) return { error: "days" };
  const sections: ShareSections = {
    showContributions: !!input.showContributions,
    showRecommendations: !!input.showRecommendations,
    showSkills: !!input.showSkills,
    showThanks: !!input.showThanks,
  };
  if (!hasAnySection(sections)) return { error: "nothing" };
  const active = await prisma.profileShareLink.count({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
  });
  if (active >= SHARE_LINK_MAX_ACTIVE) return { error: "max" };
  await prisma.profileShareLink.create({
    data: { userId, token: newShareToken(), label, expiresAt, ...sections },
  });
  revalidatePath("/[locale]/my-goodtribes", "page");
  return { ok: true };
}

export async function revokeShareLink(id: string): Promise<Result> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "login" };
  const res = await prisma.profileShareLink.updateMany({
    where: { id, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (res.count === 0) return { error: "notFound" };
  revalidatePath("/[locale]/my-goodtribes", "page");
  return { ok: true };
}
