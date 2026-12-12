import { prisma } from "@/lib/prisma";
import { uniqueCallSlug } from "./public";
import { enqueueCallPublishedMatch } from "./matching";

// Publishing a funding call, shared by site admin's "Publicera" and the
// automatic publishing of imported calls (beslut 10, #681).

export type PublishCheck = { title: string; summary: string | null; url: string | null; deadline: Date | null; rolling: boolean };

/** What a call still needs before anyone sees it (empty = ready). Pure. */
export function missingForPublish(call: PublishCheck, now = Date.now()): string[] {
  const missing: string[] = [];
  if (!call.summary?.trim()) missing.push("sammanfattning");
  if (!call.url) missing.push("länk till finansiären");
  if (!call.deadline && !call.rolling) missing.push("deadline");
  if (call.deadline && call.deadline.getTime() < now) missing.push("deadline i framtiden");
  return missing;
}

/** Publishes a ready call. The caller checks missingForPublish first. */
export async function publishCallRecord(id: string, publishedById: string): Promise<{ slug: string }> {
  const call = await prisma.fundingCall.findUniqueOrThrow({ where: { id }, select: { title: true, slug: true } });
  // The public address is set once and kept, so shared links don't break.
  const slug = call.slug ?? (await uniqueCallSlug(call.title));
  await prisma.fundingCall.update({ where: { id }, data: { status: "PUBLISHED", slug, publishedAt: new Date(), publishedById, changedAt: null } });
  // Projects it fits hear about it (#345).
  await enqueueCallPublishedMatch(id);
  return { slug };
}
