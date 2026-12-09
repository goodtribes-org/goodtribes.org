"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canManageChallenges } from "@/lib/challenges";
import { createOrgWebhook, deleteOrgWebhook, enableOrgWebhook, sendTestWebhook, type CreateResult } from "@/lib/orgWebhooks";

// Webhooks för organisationer (#609): the organisation's leads and site admins only.
async function leadOf(slug: string) {
  const userId = (await auth())?.user?.id;
  const org = await prisma.organisation.findUnique({ where: { slug }, select: { id: true, verified: true } });
  if (!org || !userId || !(await canManageChallenges(org, userId))) throw new Error("Not allowed");
  return { orgId: org.id, userId };
}

export async function addWebhook(slug: string, url: string, events: string[]): Promise<CreateResult> {
  const { orgId, userId } = await leadOf(slug);
  const result = await createOrgWebhook(orgId, userId, url, events);
  revalidatePath(`/[locale]/org/${slug}/webhooks`, "page");
  return result;
}

export async function removeWebhook(slug: string, id: string) {
  const { orgId } = await leadOf(slug);
  await deleteOrgWebhook(orgId, id);
  revalidatePath(`/[locale]/org/${slug}/webhooks`, "page");
}

export async function reenableWebhook(slug: string, id: string) {
  const { orgId } = await leadOf(slug);
  await enableOrgWebhook(orgId, id);
  revalidatePath(`/[locale]/org/${slug}/webhooks`, "page");
}

export async function testWebhook(slug: string, id: string): Promise<boolean> {
  const { orgId } = await leadOf(slug);
  const ok = await sendTestWebhook(orgId, id);
  revalidatePath(`/[locale]/org/${slug}/webhooks`, "page");
  return ok;
}
