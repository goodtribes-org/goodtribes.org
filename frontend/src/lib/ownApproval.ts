import type { Prisma } from "@prisma/client";
import { agentUserIds } from "@/lib/aiAgents";
import { isLeadRole, isSiteAdmin } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { mayGiveOwnApproval, type Approver } from "@/lib/ownApprovalRules";
import { prisma } from "@/lib/prisma";
import { logStewardship } from "@/lib/stewardship";

// Approving one's own tasks (#1113): the rule is in ownApprovalRules.ts.

/** What this person may approve in the project. Followers and outsiders: nothing. */
export async function approverIn(projectId: string, userId: string): Promise<Approver> {
  const m = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true, mayApproveOwn: true, project: { select: { ownerId: true } } },
  });
  if (!m || m.role === "FOLLOWER") return { userId, isLead: false, mayOwn: false };
  return { userId, isLead: isLeadRole(m.role), mayOwn: m.mayApproveOwn || m.project.ownerId === userId };
}

/** Cards this person has worked on, the same as workersOn: what a lead without the right leaves to someone else. */
export function ownWorkWhere(userId: string): Prisma.KanbanCardWhereInput {
  const nobodyTicked = { subtasks: { none: { completedById: { not: null } } } };
  return {
    OR: [
      { forManyFromId: null, subtasks: { some: { completedById: userId } } },
      { assigneeId: userId, OR: [nobodyTicked, { forManyFromId: { not: null } }] },
      { assigneeId: null, createdById: userId, ...nobodyTicked },
    ],
  };
}

export type GiveResult = { ok: true } | { ok: false; error: "not_allowed" };

/** The founder gives or takes back the right to approve one's own tasks. What has been paid stays. */
export async function setOwnApproval(projectId: string, actorId: string, targetId: string, give: boolean): Promise<GiveResult> {
  const [project, member, agents, admin] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { id: true, slug: true, title: true, ownerId: true } }),
    prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: targetId } }, select: { role: true } }),
    agentUserIds(),
    isSiteAdmin(actorId),
  ]);
  if (!project || !mayGiveOwnApproval({ actorId, ownerId: project.ownerId, ownerIsAgent: agents.has(project.ownerId), actorIsSiteAdmin: admin })) return { ok: false, error: "not_allowed" };
  if (!member || member.role === "FOLLOWER" || agents.has(targetId) || targetId === project.ownerId) return { ok: false, error: "not_allowed" };
  const changed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.projectMember.updateMany({ where: { projectId, userId: targetId, mayApproveOwn: !give, role: { not: "FOLLOWER" } }, data: { mayApproveOwn: give } });
    if (count) await logStewardship({ project, kind: give ? "OWN_APPROVAL_GIVEN" : "OWN_APPROVAL_TAKEN", actorId, toUserId: targetId, byAdmin: actorId !== project.ownerId }, tx);
    return count > 0;
  });
  // Pressed twice, or already so: nothing to tell.
  if (changed && targetId !== actorId) {
    await createNotification({
      userId: targetId,
      type: give ? "own_approval_given" : "own_approval_taken",
      title: give ? `Du får nu godkänna dina egna uppgifter i ”${project.title}”` : `Dina uppgifter i ”${project.title}” godkänns av en ledare igen`,
      url: `/projects/${project.slug}/teamet`,
    }).catch(() => {});
  }
  return { ok: true };
}
