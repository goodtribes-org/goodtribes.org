import { prisma } from "@/lib/prisma";
import { toDisplayPhase } from "@/lib/projectPhase";

// Impact per fas (#435 del 2): every impact metric and reported figure is
// marked with the phase the project was in when it was added, so each
// phase's Impact moment on Arbetsytan shows what that phase contributed.
// SPRINT is merged into IDEA, as everywhere else.
export async function currentImpactPhase(projectSlug: string) {
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { phase: true } });
  return project ? toDisplayPhase(project.phase) : null;
}
