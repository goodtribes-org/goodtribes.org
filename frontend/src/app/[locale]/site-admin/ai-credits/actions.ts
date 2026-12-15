"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/authz";
import { AI_POOLS, decideAiCreditRequest, topUpAiPool, type AiPoolAccount } from "@/lib/aiCredits";
import { createNotification } from "@/lib/notify";
import { retryAiBatchRequest } from "@/lib/aiBatch";
import { runCostWatch } from "@/lib/aiCostWatch";

// A site admin's decision on a project's application for more AI credits
// (#370). The requester is told either way.
export async function decideAiCredits(requestId: string, approve: boolean, formData: FormData) {
  const adminId = await requireAdminSession();
  const note = String(formData.get("note") ?? "");
  const res = approve
    ? await decideAiCreditRequest(requestId, adminId, { approve: true, credits: Number(formData.get("credits")), note })
    : await decideAiCreditRequest(requestId, adminId, { approve: false, note });
  if (!res.ok) return;

  const { request, granted } = res;
  if (request.requestedById) {
    await createNotification({
      userId: request.requestedById,
      type: "ai_credits",
      title: approve ? `${request.project.title} fick ${granted} AI-krediter` : `Ansökan om AI-krediter för ${request.project.title} beviljades inte`,
      body: note.trim() || undefined,
      url: `/projects/${request.project.slug}/edit`,
    });
  }
  revalidatePath("/site-admin/ai-credits");
  revalidatePath(`/projects/${request.project.slug}/edit`);
}

// A site admin tops up one of the pools for the rest of the month (steg 5, #511).
export async function topUpPool(account: AiPoolAccount, formData: FormData) {
  const adminId = await requireAdminSession();
  if (!AI_POOLS.includes(account)) return;
  await topUpAiPool(account, Number(formData.get("credits")), adminId);
  revalidatePath("/site-admin/ai-credits");
}

// Send a failed batch request again with the next batch (#585).
export async function retryBatchRequest(id: string) {
  await requireAdminSession();
  await retryAiBatchRequest(id);
  revalidatePath("/site-admin/ai-credits");
}

// Kostnadsvakten (#734): run it now instead of waiting for the night's run.
// Reads the providers and the log only; it changes nothing but its own row
// and, for new alerts, the site admins' notifications.
export async function runCostWatchNow() {
  await requireAdminSession();
  await runCostWatch();
  revalidatePath("/site-admin/ai-credits");
}
