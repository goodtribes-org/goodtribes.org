import type { ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { countPhasesPassed } from "@/lib/badgeRules";

export { buildBadges, type Badge } from "@/lib/badgeRules";

// Märken på profilen (#536): the database side. Rules in lib/badgeRules.ts.

/** Published projects only, same as the rest of the member page. */
export async function getPhasesPassed(userId: string): Promise<Map<ProjectPhase, number>> {
  const worked = await prisma.kanbanCard.findMany({
    where: { assigneeId: userId, column: "DONE", phase: { not: null }, project: PUBLIC_PROJECT_WHERE },
    select: { projectSlug: true, phase: true },
    distinct: ["projectSlug", "phase"],
  });
  if (!worked.length) return new Map();
  const slugs = [...new Set(worked.map((w) => w.projectSlug))];
  const gates = await prisma.phaseGateDecision.findMany({
    where: { outcome: "CONTINUE", project: { slug: { in: slugs } } },
    select: { fromPhase: true, project: { select: { slug: true } } },
  });
  return countPhasesPassed(
    worked.map((w) => ({ projectSlug: w.projectSlug, phase: w.phase! })),
    gates.map((g) => ({ projectSlug: g.project.slug, fromPhase: g.fromPhase })),
  );
}
