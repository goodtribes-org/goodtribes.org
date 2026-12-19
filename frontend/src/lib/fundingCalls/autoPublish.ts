import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { getStewardUser, isAgentEmail } from "@/lib/aiAgents";
import { createNotification } from "@/lib/notify";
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
//
// P1-3 (Niklas, 2026-12-19): a narrow exception with a responsible person,
// a source check, a log and a way back. The person who switched the flag on
// is responsible: they get a notification for every call published, with a
// link to the call where it can be unpublished. Without a responsible human
// (an agent account, a deleted one, nobody) nothing is published.

export const AUTO_PUBLISH_PER_RUN = 5;

/** The drafts the sweep may try, oldest first. */
export function autoPublishCandidatesWhere(now = new Date()) {
  return {
    status: "DRAFT" as const,
    publishedAt: null,
    // Imported from a funder's feed only: a call an admin created by hand
    // (no externalId) is never published automatically (P1-3, Codex 14:58).
    externalId: { not: null },
    aiSuggestedAt: null,
    OR: [{ rolling: true }, { deadline: { gt: now } }, { deadline: null }],
  };
}

export async function autoPublishImportedCalls(now = new Date()): Promise<{ tried: number; published: number; left: number; stopped?: string }> {
  const out = { tried: 0, published: 0, left: 0 } as { tried: number; published: number; left: number; stopped?: string };
  if (!(await isFeatureEnabled("funding-calls-autopublish"))) return out;
  const responsible = await autoPublishResponsible();
  if (!responsible) {
    out.stopped = "no_responsible";
    return out;
  }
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
    logger.info("funding call auto-published", { id, slug, responsible: responsible.id });
    await createNotification({
      userId: responsible.id,
      type: "funding_call_auto_published",
      title: `Utlysningen "${call.title}" publicerades automatiskt`,
      body: "Du är ansvarig för automatiskt publicerade utlysningar. Kontrollera den och avpublicera den om något är fel.",
      url: `/site-admin/funding-calls/${id}`,
    });
  }
  return out;
}

/** Who answers for automatic publishing: the person who switched the flag on. */
export async function autoPublishResponsible(): Promise<{ id: string; name: string | null } | null> {
  const flag = await prisma.featureFlag.findUnique({ where: { key: "funding-calls-autopublish" }, select: { updatedById: true } });
  if (!flag?.updatedById) return null;
  const user = await prisma.user.findUnique({ where: { id: flag.updatedById }, select: { id: true, name: true, email: true, deletedAt: true } });
  if (!user || user.deletedAt || isAgentEmail(user.email ?? "")) return null;
  return { id: user.id, name: user.name };
}
