import type { ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { toDisplayPhase } from "@/lib/projectPhase";
import { monthStart } from "@/lib/monthStart";

// Månadens framsteg (#537, epic #515): the phases published projects got
// through this month (a CONTINUE at a gate). Newest first, never ranked.

export const MONTH_PROGRESS_MAX = 12;

export type MonthProgressItem = {
  gateId: string;
  phase: ProjectPhase;
  date: Date;
  deciderId: string;
  project: { slug: string; title: string; image: string | null };
};

export async function getMonthProgress(now = new Date()): Promise<MonthProgressItem[]> {
  const gates = await prisma.phaseGateDecision.findMany({
    where: { outcome: "CONTINUE", createdAt: { gte: monthStart(now) }, project: PUBLIC_PROJECT_WHERE },
    orderBy: { createdAt: "desc" },
    take: MONTH_PROGRESS_MAX,
    select: { id: true, fromPhase: true, createdAt: true, decidedById: true, project: { select: { slug: true, title: true, imageUrl: true } } },
  });
  return gates.map((g) => ({
    gateId: g.id,
    phase: toDisplayPhase(g.fromPhase),
    date: g.createdAt,
    deciderId: g.decidedById,
    project: { slug: g.project.slug, title: g.project.title, image: g.project.imageUrl },
  }));
}
