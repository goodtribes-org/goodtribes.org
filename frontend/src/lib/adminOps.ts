import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { isSiteAdminRole } from "@/lib/authz";
import { startAiJob } from "@/lib/aiJobs";
import { saveLeanCanvasField } from "@/lib/projectTextSave";
import { LEAN_CANVAS_BLOCKS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { ADMIN_OP_SECTIONS } from "@/lib/adminOpsJobs";
import { blocksToWrite, gateBriefAllowed, type AdminOpRequest } from "@/lib/adminOpsRules";

// Runs what /api/admin/ops lets through (#584). Every op goes through the
// function the project's own page uses; the AI ones start a background job
// per project and answer with its id (GET /api/admin/ops/jobs?ids=…).

export type AdminOpResult = { project: string } & Record<string, unknown>;

type Actor = { id: string };

/** The site admin the request acts as (user id or email), or null if it isn't one. */
export async function resolveActor(idOrEmail: string): Promise<Actor | null> {
  const where = idOrEmail.includes("@") ? { email: idOrEmail } : { id: idOrEmail };
  const user = await prisma.user.findUnique({ where, select: { id: true, siteRole: true, deletedAt: true } });
  if (!user || user.deletedAt || !isSiteAdminRole(user.siteRole)) return null;
  return { id: user.id };
}

const PROJECT_SELECT = { id: true, slug: true, title: true, phase: true, aiMode: true, publishedAt: true, removedAt: true } as const;

export async function runAdminOp(req: AdminOpRequest, actor: Actor): Promise<AdminOpResult[]> {
  const rows = await prisma.project.findMany({ where: { slug: { in: req.projects } }, select: PROJECT_SELECT });
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  logger.info("admin op", { action: req.action, projects: req.projects.length, actingAs: actor.id, requestedBy: req.requestedBy });

  const results: AdminOpResult[] = [];
  for (const slug of req.projects) {
    const p = bySlug.get(slug);
    if (!p || p.removedAt) {
      results.push({ project: slug, error: "not_found" });
      continue;
    }
    try {
      results.push({ project: slug, ...(await runOne(req, p, actor)) });
    } catch (err) {
      logger.error("admin op failed", { action: req.action, project: slug, err: String(err) });
      results.push({ project: slug, error: "failed" });
    }
  }
  return results;
}

type ProjectRow = { id: string; slug: string; title: string; phase: string; aiMode: string | null; publishedAt: Date | null };

async function runOne(req: AdminOpRequest, p: ProjectRow, actor: Actor): Promise<Record<string, unknown>> {
  switch (req.action) {
    case "status":
      return projectStatus(p);
    case "canvas.set-block": {
      const canvas = await prisma.leanCanvas.findUnique({ where: { projectSlug: p.slug } });
      const { write, kept } = blocksToWrite(canvas as Record<string, unknown> | null, req.blocks ?? {}, !!req.overwrite);
      // One write per block, exactly as the canvas page saves them: each gets
      // a version snapshot and the edit is recorded as the site admin's.
      for (const [field, value] of write) await saveLeanCanvasField(p.slug, p.id, field, value, actor.id);
      if (write.length) revalidatePath(`/projects/${p.slug}`, "layout");
      return { written: write.map(([f]) => f), kept };
    }
    case "gate.brief":
      if (!gateBriefAllowed(p.phase)) return { error: "phase_not_supported", phase: p.phase };
      return startJob("admin-gate-brief", p, actor, req.requestedBy);
    case "market-scan":
      return startJob("admin-market-scan", p, actor, req.requestedBy);
  }
}

async function startJob(kind: "admin-gate-brief" | "admin-market-scan", p: ProjectRow, actor: Actor, requestedBy: string) {
  const started = await startAiJob({
    kind,
    params: { projectId: p.id, projectSlug: p.slug, userId: actor.id, sections: [...ADMIN_OP_SECTIONS], requestedBy },
  });
  return started.ok ? { jobId: started.jobId } : { error: started.reason };
}

// What a site admin would read off the Idé page, without any AI.
async function projectStatus(p: ProjectRow) {
  const [canvas, scanEntries, brief, decisions] = await Promise.all([
    prisma.leanCanvas.findUnique({ where: { projectSlug: p.slug } }),
    prisma.marketScanEntry.count({ where: { projectSlug: p.slug } }),
    prisma.aiInsight.findFirst({ where: { projectId: p.id, kind: "PHASE_GATE" }, orderBy: { createdAt: "desc" }, select: { content: true, createdAt: true } }),
    prisma.phaseGateDecision.count({ where: { projectId: p.id } }),
  ]);
  const emptyBlocks = LEAN_CANVAS_BLOCKS.map((b) => b.field).filter((f) => {
    const v = (canvas as Record<string, unknown> | null)?.[f];
    return !(typeof v === "string" && v.trim());
  });
  const { ideaGateCriteria } = await import("@/lib/phaseGate");
  const { interviewCount } = await ideaGateCriteria(p.id, p.slug);
  return {
    title: p.title,
    phase: p.phase,
    aiMode: p.aiMode ?? "default",
    published: !!p.publishedAt,
    emptyCanvasBlocks: emptyBlocks,
    marketScanEntries: scanEntries,
    interviews: interviewCount,
    gateBrief: brief ? { recommendation: (brief.content as { recommendation?: string }).recommendation ?? null, at: brief.createdAt } : null,
    gateDecisions: decisions,
  };
}

/** A few jobs' state, for GET /api/admin/ops/jobs. */
export async function adminJobStatus(ids: string[]) {
  const jobs = await prisma.aiJob.findMany({
    where: { id: { in: ids }, kind: { startsWith: "admin-" } },
    select: { id: true, kind: true, status: true, stopReason: true, lastError: true, calls: true, params: true, createdAt: true, finishedAt: true, project: { select: { slug: true } } },
  });
  const spend = await prisma.aiCall.groupBy({ by: ["jobId"], where: { jobId: { in: jobs.map((j) => j.id) } }, _sum: { costMicroUsd: true } });
  const spent = new Map(spend.map((s) => [s.jobId, s._sum.costMicroUsd ?? 0]));
  return jobs.map((j) => {
    const params = j.params as Record<string, unknown>;
    return {
      id: j.id,
      kind: j.kind,
      project: j.project.slug,
      status: j.status,
      stopReason: j.stopReason,
      error: j.lastError,
      result: params.opResult ?? null,
      calls: j.calls,
      // 100 credits = $1, so one credit is 10 000 micro-dollars.
      credits: Math.round(((spent.get(j.id) ?? 0) / 10_000) * 10) / 10,
      createdAt: j.createdAt,
      finishedAt: j.finishedAt,
    };
  });
}
