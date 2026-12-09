import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AiJobParams } from "@/lib/aiJobs";
import type { AiJobRunner } from "@/lib/aiJobRunners";

// The admin API's background ops (#584) as AiJob runners: one section ("run")
// per job and project. Each calls the same function the project's own button
// does, as background work under the job's cap (lib/aiJobRules.ts), so it
// doesn't count against any person's hourly limit. The outcome is kept on the
// job (params.opStatus / params.opResult) for GET /api/admin/ops/jobs.

const SECTION = "run";

async function setOutcome(jobId: string, opStatus: "done" | "failed", opResult: Record<string, unknown>) {
  const job = await prisma.aiJob.findUnique({ where: { id: jobId }, select: { params: true } });
  if (!job) return;
  await prisma.aiJob.update({
    where: { id: jobId },
    data: { params: { ...(job.params as Record<string, unknown>), opStatus, opResult } as Prisma.InputJsonObject },
  });
}

function refresh(slug: string) {
  try {
    revalidatePath(`/projects/${slug}`, "layout");
  } catch {
    // Outside a request (a script): the page picks it up on its next render.
  }
}

function opRunner(run: (p: AiJobParams, jobId: string) => Promise<Record<string, unknown>>): AiJobRunner {
  return {
    async status(p) {
      return { [SECTION]: typeof p.opStatus === "string" ? p.opStatus : "pending" };
    },
    async run(p, _sections, jobId) {
      try {
        const result = await run(p, jobId);
        await setOutcome(jobId, "done", result);
        refresh(p.projectSlug);
      } catch (err) {
        await setOutcome(jobId, "failed", { error: err instanceof Error ? err.message : String(err) });
        throw err;
      }
    },
    // The job's own status and lastError say what happened.
    async markFailed() {},
  };
}

export const ADMIN_OP_RUNNERS = {
  "admin-gate-brief": opRunner(async (p, jobId) => {
    const { runGateBrief } = await import("@/lib/phaseGate");
    const brief = await runGateBrief(p.projectId, p.projectSlug, null, { jobId });
    return { recommendation: brief.recommendation, nextFocus: brief.nextFocus };
  }),
  "admin-market-scan": opRunner(async (p, jobId) => {
    const { getAiClientFor } = await import("@/lib/aiMode");
    const gate = await getAiClientFor({
      task: "idea.market-scan",
      initiator: "BACKGROUND",
      jobId,
      kind: "assist",
      userId: null,
      projectId: p.projectId,
      stepKey: "market_scan_partners",
      language: "project",
    });
    if (!gate.ok) throw new Error(`gate: ${gate.reason}`);
    const { runAndSaveMarketScan } = await import("@/lib/marketScan");
    const found = await runAndSaveMarketScan(gate.client, p.projectSlug);
    return { found };
  }),
} satisfies Record<string, AiJobRunner>;

export const ADMIN_OP_SECTIONS = [SECTION];
