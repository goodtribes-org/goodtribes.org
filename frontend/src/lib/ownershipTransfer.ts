import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notify";
import { logStewardship } from "@/lib/stewardship";
import { announceDreamTakenOver } from "@/lib/openDreamAnnounce";

// Steg 17 (#565): passing a project on, shared by the project's own settings
// (transferOwnership) and the admin API's ownership.set (#641). Who may do it
// is checked by the caller (checkTransfer, or a site admin's key); this only
// does it. The new owner becomes a FOUNDER member; the old owner stays a
// member with the role they had. Every transfer is logged, and both the old
// and the new owner hear of it (never the person who did it).

export type OwnershipProject = { id: string; slug: string; title: string; ownerId: string; initiatorId?: string | null };

export async function applyOwnershipTransfer(p: {
  project: OwnershipProject;
  toUserId: string;
  // null when the platform passed it on by its own rule (#667).
  actorId: string | null;
  reason: string | null;
  byAdmin: boolean;
  // Also record them as the one who started it ("Startat av").
  setInitiator?: boolean;
}): Promise<{ ownerChanged: boolean; initiatorChanged: boolean }> {
  const { project, toUserId, actorId } = p;
  const ownerChanged = project.ownerId !== toUserId;
  const initiatorChanged = !!p.setInitiator && project.initiatorId !== toUserId;
  if (!ownerChanged && !initiatorChanged) return { ownerChanged, initiatorChanged };

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: project.id },
      data: { ...(ownerChanged ? { ownerId: toUserId, abandonedAt: null } : {}), ...(initiatorChanged ? { initiatorId: toUserId } : {}) },
    });
    await tx.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId: toUserId } },
      create: { projectId: project.id, userId: toUserId, role: "FOUNDER" },
      update: { role: "FOUNDER" },
    });
    if (ownerChanged) {
      await tx.projectOwnershipInterest.deleteMany({ where: { projectId: project.id } });
      // The release is over: its questions go too (#667).
      await tx.dreamHandoverAsk.deleteMany({ where: { projectId: project.id } });
      await logStewardship({ project, kind: "TRANSFERRED", actorId, fromUserId: project.ownerId, toUserId, reason: p.reason, byAdmin: p.byAdmin }, tx);
    }
  });

  if (ownerChanged) {
    if (toUserId !== actorId) {
      await createNotification({ userId: toUserId, type: "ownership_transferred", title: `Du är nu ägare av ${project.title}`, url: `/projects/${project.slug}` });
    }
    if (project.ownerId !== actorId) {
      await createNotification({
        userId: project.ownerId,
        type: "ownership_transferred_away",
        title: `Du är inte längre ägare av ${project.title}`,
        body: p.reason ? `Skäl: ${p.reason}` : undefined,
        url: `/projects/${project.slug}/tidslinje`,
      });
    }
    // An answer to a challenge got a new driver: the organisation hears it.
    void announceDreamTakenOver(project.id, toUserId);
  }
  return { ownerChanged, initiatorChanged };
}
