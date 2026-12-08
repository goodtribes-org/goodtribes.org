// AI-motorns steg 9 (#552): a fill as a job. It survives its process dying
// (the sweep runs what's left), only one process takes it, it stops at its
// caps, a cancelled job makes no more calls, and the brake stops everything.
// The fill itself is a fake runner on the real PhaseFill table; the AI is
// never called — beforeJobCall is what every call goes through.
import { prisma } from "@/lib/prisma";

const mockRun = jest.fn();
jest.mock("../../lib/aiJobRunners", () => {
  const { prisma: db } = jest.requireActual("../../lib/prisma");
  const set = (projectId: string, section: string, state: string) =>
    db.$executeRaw`UPDATE "PhaseFill" SET "status" = "status" || jsonb_build_object(${section}::text, ${state}::text) WHERE "projectId" = ${projectId} AND "phase" = 'PILOT'::"ProjectPhase"`;
  return {
    AI_JOB_RUNNERS: {
      uppstart: {
        status: async (p: { projectId: string }) =>
          ((await db.phaseFill.findUnique({ where: { projectId_phase: { projectId: p.projectId, phase: "PILOT" } } }))?.status ?? {}) as Record<string, string>,
        run: async (p: { projectId: string }, sections: string[], jobId: string) => {
          await mockRun(p, sections, jobId);
          for (const s of sections) await set(p.projectId, s, "done");
        },
        markFailed: async (p: { projectId: string }, sections: string[]) => {
          for (const s of sections) await set(p.projectId, s, "failed");
        },
      },
    },
  };
});

import { AiJobStopped, beforeJobCall, cancelAiJob, resetBackgroundBrakeCache, resumeAiJobs, runAiJob, startAiJob } from "@/lib/aiJobs";

const s = `${process.pid}-aijobs`;
const MIN = 60_000;

describe("AI jobs (integration)", () => {
  let userId = "";
  let projectId = "";
  let slug = "";

  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `lead-${s}@test.goodtribes.org`, name: "Lead" } });
    userId = user.id;
    const project = await prisma.project.create({ data: { slug: `aijobs-${s}`, title: "Jobb", ownerId: userId, tags: [], sdgGoals: [] } });
    projectId = project.id;
    slug = project.slug;
  });

  beforeEach(async () => {
    mockRun.mockReset();
    await prisma.aiJob.deleteMany({ where: { projectId } });
    await prisma.aiCall.deleteMany({ where: { projectId } });
    await prisma.featureFlag.deleteMany({ where: { key: "ai-background-stop" } });
    resetBackgroundBrakeCache();
  });

  afterAll(async () => {
    await prisma.featureFlag.deleteMany({ where: { key: "ai-background-stop" } });
    await prisma.aiCall.deleteMany({ where: { projectId } });
    await prisma.project.delete({ where: { id: projectId } }).catch(() => {});
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  });

  const fillStatus = (status: Record<string, string>) =>
    prisma.phaseFill.upsert({
      where: { projectId_phase: { projectId, phase: "PILOT" } },
      create: { projectId, phase: "PILOT", status },
      update: { status },
    });
  const statusNow = async () => (await prisma.phaseFill.findUnique({ where: { projectId_phase: { projectId, phase: "PILOT" } } }))?.status as Record<string, string>;
  const params = (sections: string[]) => ({ projectId, projectSlug: slug, userId, sections });
  // A job that was running when its process died: the lease has lapsed.
  const deadJob = (sections: string[], extra: Record<string, unknown> = {}) =>
    prisma.aiJob.create({
      data: { projectId, kind: "uppstart", params: params(sections), status: "RUNNING", attempts: 1, maxCalls: 15, maxCostMicroUsd: 400_000, leaseUntil: new Date(Date.now() - MIN), ...extra },
    });
  const waitFor = async (check: () => Promise<boolean>) => {
    for (let i = 0; i < 50 && !(await check()); i++) await new Promise((r) => setTimeout(r, 50));
  };

  it("starts, runs and ends a job; a second start joins it", async () => {
    await fillStatus({ mvp: "pending", plan: "pending" });
    const a = await startAiJob({ kind: "uppstart", params: params(["mvp", "plan"]) });
    expect(a.ok).toBe(true);
    const id = a.ok ? a.jobId : "";
    await waitFor(async () => (await prisma.aiJob.findUnique({ where: { id } }))?.status === "DONE");
    expect((await prisma.aiJob.findUnique({ where: { id } }))?.status).toBe("DONE");
    expect(await statusNow()).toEqual({ mvp: "done", plan: "done" });
    expect(mockRun).toHaveBeenCalledTimes(1);
  });

  it("joins a running job instead of starting a second", async () => {
    const live = await prisma.aiJob.create({
      data: { projectId, kind: "uppstart", params: params(["mvp"]), status: "RUNNING", attempts: 1, maxCalls: 15, maxCostMicroUsd: 400_000, leaseUntil: new Date(Date.now() + 5 * MIN) },
    });
    const b = await startAiJob({ kind: "uppstart", params: params(["tasks"]) });
    expect(b).toEqual({ ok: true, jobId: live.id });
    expect(((await prisma.aiJob.findUniqueOrThrow({ where: { id: live.id } })).params as { sections: string[] }).sections).toEqual(["mvp", "tasks"]);
    expect(await prisma.aiJob.count({ where: { projectId } })).toBe(1);
  });

  it("finishes after its process died: the sweep runs only what was left", async () => {
    await fillStatus({ mvp: "done", plan: "running", tasks: "pending" });
    const job = await deadJob(["mvp", "plan", "tasks"]);
    expect(await resumeAiJobs()).toEqual({ resumed: 1, failed: 0 });
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][1]).toEqual(["plan", "tasks"]);
    expect(mockRun.mock.calls[0][2]).toBe(job.id);
    const after = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(after.status).toBe("DONE");
    expect(after.attempts).toBe(2);
    expect(await statusNow()).toEqual({ mvp: "done", plan: "done", tasks: "done" });
  });

  it("is taken by one process only", async () => {
    await fillStatus({ plan: "pending" });
    const job = await deadJob(["plan"]);
    await Promise.all([runAiJob(job.id), runAiJob(job.id), resumeAiJobs()]);
    expect(mockRun).toHaveBeenCalledTimes(1);
  });

  it("gives up after its attempts, and the page gets its retry", async () => {
    await fillStatus({ plan: "running" });
    const job = await deadJob(["plan"], { attempts: 3 });
    expect(await resumeAiJobs()).toEqual({ resumed: 0, failed: 1 });
    expect(mockRun).not.toHaveBeenCalled();
    expect((await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } })).stopReason).toBe("attempts");
    expect(await statusNow()).toEqual({ plan: "failed" });
  });

  it("stops at its cost cap and at its call cap", async () => {
    const live = { status: "RUNNING" as const, leaseUntil: new Date(Date.now() + 5 * MIN) };
    const byCost = await deadJob(["plan"], { ...live, maxCostMicroUsd: 1000 });
    await beforeJobCall(byCost.id);
    await prisma.aiCall.create({ data: { projectId, task: "phase.fill", feature: "project-plan", initiator: "BACKGROUND", jobId: byCost.id, provider: "anthropic", outcome: "OK", costMicroUsd: 1200 } });
    await expect(beforeJobCall(byCost.id)).rejects.toEqual(new AiJobStopped("cost_cap"));
    expect((await prisma.aiJob.findUniqueOrThrow({ where: { id: byCost.id } })).stopReason).toBe("cost_cap");

    await prisma.aiJob.deleteMany({ where: { projectId } });
    const byCalls = await deadJob(["plan"], { ...live, maxCalls: 2 });
    await beforeJobCall(byCalls.id);
    await beforeJobCall(byCalls.id);
    await expect(beforeJobCall(byCalls.id)).rejects.toEqual(new AiJobStopped("call_cap"));
    expect((await prisma.aiJob.findUniqueOrThrow({ where: { id: byCalls.id } })).calls).toBe(2);
  });

  it("a cancelled job makes no more calls and ends with the rest failed", async () => {
    await fillStatus({ mvp: "done", plan: "running" });
    const job = await deadJob(["mvp", "plan"], { leaseUntil: new Date(Date.now() + 5 * MIN) });
    await beforeJobCall(job.id);
    expect(await cancelAiJob(job.id, userId)).toBe(true);
    await expect(beforeJobCall(job.id)).rejects.toEqual(new AiJobStopped("cancelled"));
    // The running process notices and ends the job; simulate that it died instead.
    await prisma.aiJob.update({ where: { id: job.id }, data: { leaseUntil: new Date(Date.now() - MIN) } });
    await runAiJob(job.id);
    expect(mockRun).not.toHaveBeenCalled();
    const after = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(after.status).toBe("CANCELLED");
    expect(await statusNow()).toEqual({ mvp: "done", plan: "failed" });
  });

  it("a queued job is cancelled at once", async () => {
    await fillStatus({ plan: "pending" });
    const job = await prisma.aiJob.create({ data: { projectId, kind: "uppstart", params: params(["plan"]), maxCalls: 15, maxCostMicroUsd: 400_000 } });
    await cancelAiJob(job.id, userId);
    expect((await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("CANCELLED");
    expect(await statusNow()).toEqual({ plan: "failed" });
  });

  it("the brake stops new jobs and running ones", async () => {
    const live = await deadJob(["plan"], { leaseUntil: new Date(Date.now() + 5 * MIN) });
    await prisma.featureFlag.create({ data: { key: "ai-background-stop", state: "ON" } });
    resetBackgroundBrakeCache();
    expect(await startAiJob({ kind: "uppstart", params: params(["tasks"]) })).toEqual({ ok: false, reason: "paused" });
    await expect(beforeJobCall(live.id)).rejects.toEqual(new AiJobStopped("paused"));
  });
});
