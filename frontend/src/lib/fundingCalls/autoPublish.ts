import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { getStewardUser } from "@/lib/aiAgents";
import { suggestCallFields } from "./analyze";
import { missingForPublish, publishCallRecord } from "./publish";

// Importerade utlysningar publiceras automatiskt av AI (målbilden, beslut 10,
// Niklas 2026-12-11; #681). Behind the flag funding-calls-autopublish, run by
// the outbox sweep (/api/cron/process-outbox):
//   - an imported draft that was never published and is still open gets the
//     same AI suggestion as "Föreslå med AI" (grounded quotes, empty fields
//     only), paid by GoodTribes' own pool (PLATFORM_POOL);
//   - if it then has a summary, a link and a deadline (or is rolling), it is
//     published by the stewardship account (Stiftelsen GoodTribes);
//   - if not, it stays a draft for a site admin. aiSuggestedAt marks it tried,
//     so it isn't tried again; a call an admin unpublished has publishedAt and
//     is never picked.
// A refusal from the gate (empty pool, the brake, the site cap) stops the
// run; the next sweep tries again.

export const AUTO_PUBLISH_PER_RUN = 5;

/** The drafts the sweep may try, oldest first. */
export function autoPublishCandidatesWhere(now = new Date()) {
  return {
    status: "DRAFT" as const,
    publishedAt: null,
    aiSuggestedAt: null,
    OR: [{ rolling: true }, { deadline: { gt: now } }, { deadline: null }],
  };
}

export async function autoPublishImportedCalls(now = new Date()): Promise<{ tried: number; published: number; left: number; stopped?: string }> {
  const out = { tried: 0, published: 0, left: 0 } as { tried: number; published: number; left: number; stopped?: string };
  if (!(await isFeatureEnabled("funding-calls-autopublish"))) return out;
  const calls = await prisma.fundingCall.findMany({
    where: autoPublishCandidatesWhere(now),
    orderBy: { createdAt: "asc" },
    take: AUTO_PUBLISH_PER_RUN,
    select: { id: true },
  });
  if (calls.length === 0) return out;
  const steward = await getStewardUser();
  for (const { id } of calls) {
    out.tried++;
    const res = await suggestCallFields(id, { userId: null, initiator: "BACKGROUND", jobId: `funding-autopublish:${id}` });
    if (!res.ok) {
      if (res.reason === "empty" || res.reason === "not_found") {
        // Nothing to read: mark it tried, so it waits for an admin.
        await prisma.fundingCall.updateMany({ where: { id, aiSuggestedAt: null }, data: { aiSuggestedAt: now } });
        out.left++;
        continue;
      }
      out.stopped = res.reason;
      break;
    }
    const call = await prisma.fundingCall.findUnique({ where: { id }, select: { title: true, summary: true, url: true, deadline: true, rolling: true, status: true, publishedAt: true } });
    // An admin may have acted meanwhile.
    if (!call || call.status !== "DRAFT" || call.publishedAt) continue;
    if (missingForPublish(call, now.getTime()).length > 0) {
      out.left++;
      continue;
    }
    const { slug } = await publishCallRecord(id, steward.id);
    out.published++;
    revalidatePath("/utlysningar");
    revalidatePath(`/utlysningar/${slug}`);
    logger.info("funding call auto-published", { id, slug });
  }
  return out;
}
