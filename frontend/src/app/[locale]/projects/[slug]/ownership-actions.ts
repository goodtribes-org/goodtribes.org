"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { logStewardship } from "@/lib/stewardship";
import { checkTransfer } from "@/lib/stewardshipRules";
import { cleanReason } from "@/lib/projectRemovalRules";
import { applyOwnershipTransfer } from "@/lib/ownershipTransfer";
import { advanceDreamHandover, answerHandoverAsk, clearHandoverAsks, founderAsk } from "@/lib/dreamHandover";

async function isProjectFounder(projectId: string, userId: string) {
  return hasProjectRole(projectId, userId, PROJECT_LEAD_ROLES);
}

export async function markProjectAbandoned(slug: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, ownerId: true } });
  if (!project) return { error: "Project not found" };
  if (!(await isProjectFounder(project.id, session.user.id))) return { error: "Forbidden" };

  await prisma.project.update({ where: { slug }, data: { abandonedAt: new Date() } });
  await logStewardship({ project, kind: "ABANDONED", actorId: session.user.id, fromUserId: project.ownerId });
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

export async function unmarkProjectAbandoned(slug: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true } });
  if (!project) return { error: "Project not found" };
  if (!(await isProjectFounder(project.id, session.user.id))) return { error: "Forbidden" };

  await prisma.$transaction([
    prisma.project.update({ where: { slug }, data: { abandonedAt: null } }),
    prisma.projectOwnershipInterest.deleteMany({ where: { projectId: project.id } }),
  ]);
  await clearHandoverAsks(project.id);
  await logStewardship({ project, kind: "UNABANDONED", actorId: session.user.id });
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

export async function expressOwnershipInterest(slug: string, message: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, abandonedAt: true, title: true } });
  if (!project) return { error: "Project not found" };
  if (!project.abandonedAt) return { error: "Project is not looking for a new owner" };

  await prisma.projectOwnershipInterest.upsert({
    where: { projectId_userId: { projectId: project.id, userId: session.user.id } },
    create: { projectId: project.id, userId: session.user.id, message: message.trim() || null },
    update: { message: message.trim() || null },
  });

  const founders = await prisma.projectMember.findMany({
    where: { projectId: project.id, role: { in: PROJECT_LEAD_ROLES } },
    select: { userId: true },
  });
  await Promise.all(
    founders.map((f) =>
      createNotification({
        userId: f.userId,
        type: "ownership_interest",
        title: `Någon vill ta över ${project.title}`,
        url: `/projects/${slug}/edit`,
      })
    )
  );
  // Everyone in the project may already have been asked (#667): then the
  // first who asks to take it over gets it.
  after(() => advanceDreamHandover(project.id).catch(() => null));

  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

export async function withdrawOwnershipInterest(slug: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return { error: "Project not found" };

  await prisma.projectOwnershipInterest.deleteMany({
    where: { projectId: project.id, userId: session.user.id },
  });
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

// Steg 17 (#565): a lead passes the project to a real member or to someone
// who asked to take it over; a site admin may pick anyone with a reason.
// Every transfer is logged, and both the old and the new owner hear of it.
export async function transferOwnership(slug: string, newOwnerUserId: string, reason?: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, ownerId: true } });
  if (!project) return { error: "Project not found" };

  const [viewerIsLead, viewerIsAdmin, membership, interest, recipient] = await Promise.all([
    isProjectFounder(project.id, session.user.id),
    isSiteAdmin(session.user.id),
    prisma.projectMember.findUnique({ where: { projectId_userId: { projectId: project.id, userId: newOwnerUserId } }, select: { role: true } }),
    prisma.projectOwnershipInterest.findUnique({ where: { projectId_userId: { projectId: project.id, userId: newOwnerUserId } }, select: { id: true } }),
    prisma.user.findUnique({ where: { id: newOwnerUserId }, select: { id: true } }),
  ]);
  if (!recipient) return { error: "User not found" };
  const why = cleanReason(reason);
  const check = checkTransfer({
    viewerIsLead,
    viewerIsAdmin,
    recipientIsMember: !!membership && membership.role !== "FOLLOWER",
    recipientAskedToTakeOver: !!interest,
    recipientIsOwner: project.ownerId === newOwnerUserId,
    reason: why,
  });
  if (!check.ok) return { error: check.error };

  await applyOwnershipTransfer({ project, toUserId: newOwnerUserId, actorId: session.user.id, reason: why, byAdmin: check.byAdmin });

  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

// #667: the founder asks someone to drive the dream on.
export async function askToTakeOver(slug: string, userId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const res = await founderAsk(slug, session.user.id, userId);
  if (!res.ok) return { error: res.error };
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

// #667: the person asked says yes (and becomes owner) or no.
export async function answerTakeOver(slug: string, accept: boolean) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };
  const res = await answerHandoverAsk(slug, session.user.id, accept);
  if (!res.ok) return { error: res.error };
  revalidatePath(`/projects/${slug}`);
  return { ok: true, accepted: res.accepted };
}
