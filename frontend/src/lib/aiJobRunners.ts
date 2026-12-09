import type { ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AiJobKind } from "@/lib/aiJobRules";
import type { AiJobParams } from "@/lib/aiJobs";
import { capturePhaseFill, runPhaseFill, setPhaseFillState } from "@/lib/phaseFill";
import { parseFillStatus, runIdeaFillJob, setFillState, type FillSection, type IdeaFillParams } from "@/lib/ideaFill";
import { startUppstartFill, type UppstartSection } from "@/lib/uppstartFill";
import { startLanseringFill, type LanseringSection } from "@/lib/lanseringFill";
import { startEtableraFill, type EtableraSection } from "@/lib/etableraFill";
import { startSkalaFill, type SkalaSection } from "@/lib/skalaFill";
import { startImpactFill, type ImpactSection } from "@/lib/impactPhaseFill";
import { ADMIN_OP_RUNNERS } from "@/lib/adminOpsJobs";

// How each kind of job reads its status, runs its sections and gives up on
// what it didn't get to (steg 9, #552). Imported lazily by lib/aiJobs.ts, so
// the fills can import aiJobs without a cycle.

export type AiJobRunner = {
  status: (p: AiJobParams) => Promise<Partial<Record<string, string>>>;
  run: (p: AiJobParams, sections: string[], jobId: string) => Promise<void>;
  markFailed: (p: AiJobParams, sections: string[]) => Promise<void>;
};

// A phase fill is rebuilt by calling its own start function while
// capturePhaseFill catches the spec, so the job runs exactly what a fresh
// start would, for the sections still to do.
function phaseRunner<S extends string>(
  phase: ProjectPhase,
  start: (p: { projectId: string; projectSlug: string; userId: string; only?: S[] }) => Promise<void>,
): AiJobRunner {
  return {
    async status(p) {
      const row = await prisma.phaseFill.findUnique({ where: { projectId_phase: { projectId: p.projectId, phase } }, select: { status: true } });
      return (row?.status ?? {}) as Record<string, string>;
    },
    async run(p, sections, jobId) {
      const spec = await capturePhaseFill(() => start({ projectId: p.projectId, projectSlug: p.projectSlug, userId: p.userId, only: sections as S[] }));
      await runPhaseFill(spec, jobId);
    },
    async markFailed(p, sections) {
      await Promise.all(sections.map((s) => setPhaseFillState(p.projectId, phase, s, "failed")));
    },
  };
}

const ideaRunner: AiJobRunner = {
  async status(p) {
    const dream = await prisma.dreamConversation.findUnique({ where: { id: String(p.dreamId) }, select: { fillStatus: true } });
    return parseFillStatus(dream?.fillStatus);
  },
  async run(p, sections, jobId) {
    await runIdeaFillJob({ ...(p as unknown as IdeaFillParams), only: sections as FillSection[] }, jobId);
  },
  async markFailed(p, sections) {
    await Promise.all(sections.map((s) => setFillState(String(p.dreamId), s as FillSection, "failed")));
  },
};

export const AI_JOB_RUNNERS: Record<AiJobKind, AiJobRunner> = {
  idea: ideaRunner,
  uppstart: phaseRunner<UppstartSection>("PILOT", startUppstartFill),
  lansering: phaseRunner<LanseringSection>("PRODUCTION", startLanseringFill),
  etablera: phaseRunner<EtableraSection>("ESTABLISH", startEtableraFill),
  skala: phaseRunner<SkalaSection>("SCALE", startSkalaFill),
  impact: phaseRunner<ImpactSection>("IMPACT", startImpactFill),
  ...ADMIN_OP_RUNNERS,
};
