"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { representsOrganisation } from "@/lib/resourceOffers";

// L6 (#882): the organisation says a step the project recorded is right
// ("Stämmer"), or takes that back. It never changes the quantity.
export async function confirmResourceDelivery(orgSlug: string, deliveryId: string, confirmed: boolean): Promise<{ ok: true } | { error: string }> {
  const userId = (await auth())?.user?.id;
  const org = await prisma.organisation.findUnique({ where: { slug: orgSlug }, select: { id: true } });
  if (!org || !(await representsOrganisation(org.id, userId))) return { error: "forbidden" };
  const res = await prisma.projectResourceDelivery.updateMany({
    where: { id: deliveryId, offer: { organisationId: org.id } },
    data: confirmed ? { orgConfirmedAt: new Date(), orgConfirmedById: userId } : { orgConfirmedAt: null, orgConfirmedById: null },
  });
  if (res.count === 0) return { error: "notFound" };
  revalidatePath(`/org/${orgSlug}/resurser`);
  return { ok: true };
}
