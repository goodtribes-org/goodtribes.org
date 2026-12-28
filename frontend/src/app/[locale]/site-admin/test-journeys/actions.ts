"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/authz";
import { createJourney, deleteJourney } from "@/lib/testJourneys";
import { prisma } from "@/lib/prisma";

const PAGE = "/[locale]/site-admin/test-journeys";

export async function addJourney(until: string): Promise<boolean> {
  const userId = await requireAdminSession();
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const ok = await createJourney(me?.name, String(until));
  revalidatePath(PAGE, "page");
  return ok;
}

export async function removeJourney(id: string): Promise<void> {
  await requireAdminSession();
  await deleteJourney(id);
  revalidatePath(PAGE, "page");
}
