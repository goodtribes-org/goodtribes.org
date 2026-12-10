import { prisma } from "@/lib/prisma";
import { isLastFounder } from "@/lib/authz";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";

// A person leaving a project on their own (#645): the same rule as the
// "Lämna projektet" button (never the last founder), and never the owner,
// whose project would otherwise point at someone outside it. Tokens, cards
// and decisions stay as they are; only the membership row goes.

export type LeaveOutcome = "left" | "not_member" | "owner" | "last_founder";

export async function leaveProjectMembership(project: { id: string; ownerId: string }, userId: string): Promise<LeaveOutcome> {
  if (project.ownerId === userId) return "owner";
  const membership = await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId: project.id, userId } }, select: { role: true } });
  if (!membership) return "not_member";
  if (await isLastFounder(project.id, userId)) return "last_founder";
  await prisma.projectMember.delete({ where: { projectId_userId: { projectId: project.id, userId } } });
  invalidateListCache(PROJECTS_LIST_TAG);
  return "left";
}
