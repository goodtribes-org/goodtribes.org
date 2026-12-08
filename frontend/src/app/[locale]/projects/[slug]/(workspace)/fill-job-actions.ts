"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { cancelAiJob } from "@/lib/aiJobs";

// "Avbryt" on a running fill (steg 9, #552): the project's leads and site
// admins. The job stops before its next call; what it already wrote stays.
export async function cancelFillJob(jobId: string, path: string): Promise<{ ok: boolean }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { ok: false };
  const job = await prisma.aiJob.findUnique({ where: { id: jobId }, select: { projectId: true } });
  if (!job) return { ok: false };
  if (!(await hasProjectRole(job.projectId, userId, PROJECT_LEAD_ROLES)) && !(await isSiteAdmin(userId))) return { ok: false };
  const ok = await cancelAiJob(jobId, userId);
  revalidatePath(path);
  return { ok };
}
