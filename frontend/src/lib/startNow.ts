import { prisma } from "@/lib/prisma";
import { isLeadRole } from "@/lib/authz";
import { loadStartQuestions } from "@/lib/startQuestions";
import { snoozedTodoKeys } from "@/lib/remindLater";
import { startNow, type StartNow } from "@/lib/startNowRules";

/** What the start still asks of this lead (#1000), or null: rules in startNowRules.ts. */
export async function loadStartNow(
  project: { id: string; slug: string; description: string | null; phase: string; publishedAt: Date | null; removedAt: Date | null; abandonedAt: Date | null },
  userId: string,
): Promise<StartNow | null> {
  if (project.publishedAt || project.removedAt || project.abandonedAt || (project.phase !== "IDEA" && project.phase !== "SPRINT")) return null;
  const now = new Date();
  const team = await prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" } }, select: { userId: true, role: true } });
  // Its own leads only: a site admin looking in isn't asked about the dream.
  if (!isLeadRole(team.find((m) => m.userId === userId)?.role ?? null)) return null;
  const [{ questions }, later, invited, guests] = await Promise.all([
    loadStartQuestions(project),
    snoozedTodoKeys(userId, now),
    prisma.projectInvite.count({ where: { projectId: project.id, usedAt: null, declinedAt: null, expiresAt: { gt: now } } }),
    prisma.projectGuest.count({ where: { projectId: project.id, link: { closedAt: null } } }),
  ]);
  return startNow({ projectId: project.id, questions, later, alone: team.length <= 1 && invited === 0 && guests === 0 });
}
