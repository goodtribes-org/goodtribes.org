import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { isRealMember, isSiteAdmin, hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { guestHasAccess, joinOutcome, newGuestToken, type JoinOutcome } from "@/lib/projectGuestRules";

// Gästlänken till Drömfasen (#617, epic #621). See prisma/schema/project-guests.prisma.

export class GuestLinkError extends Error {
  constructor(public code: "not_allowed" | "not_found") {
    super(code);
  }
}

// A guest of the project through an open link. Memoized per request: the
// layouts, the page and its metadata all ask.
export const isDreamGuest = cache(async (projectId: string, userId: string | null | undefined): Promise<boolean> => {
  if (!userId) return false;
  const guest = await prisma.projectGuest.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { link: { select: { closedAt: true } } },
  });
  return guestHasAccess(guest);
});

// Someone on the page only as a guest: not a real member, not a site admin.
// They see the Dröm pages without the team's work (cards, notes).
export async function isOnlyGuest(projectId: string, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  if ((await isRealMember(projectId, userId)) || (await isSiteAdmin(userId))) return false;
  return isDreamGuest(projectId, userId);
}

// Leads and site admins share and close the link.
export async function canManageGuestLink(projectId: string, userId: string): Promise<boolean> {
  return (await hasProjectRole(projectId, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
}

export async function openGuestLink(projectId: string) {
  return prisma.projectGuestLink.findFirst({ where: { projectId, closedAt: null }, orderBy: { createdAt: "desc" } });
}

// The link and who came through it, for the lead's box.
export async function loadGuestLinkState(projectId: string) {
  const [link, guests] = await Promise.all([
    openGuestLink(projectId),
    prisma.projectGuest.findMany({
      where: { projectId, link: { closedAt: null } },
      orderBy: { createdAt: "asc" },
      select: { user: { select: { id: true, name: true } } },
    }),
  ]);
  return { link, guests: guests.map((g) => g.user) };
}

// One open link per project: creating returns the open one if there is one.
export async function createGuestLink(projectId: string, userId: string) {
  if (!(await canManageGuestLink(projectId, userId))) throw new GuestLinkError("not_allowed");
  const existing = await openGuestLink(projectId);
  if (existing) return existing;
  return prisma.projectGuestLink.create({ data: { projectId, createdById: userId, token: newGuestToken() } });
}

// Closing shuts out everyone who came through it, including those already in.
export async function closeGuestLink(projectId: string, userId: string) {
  if (!(await canManageGuestLink(projectId, userId))) throw new GuestLinkError("not_allowed");
  await prisma.projectGuestLink.updateMany({ where: { projectId, closedAt: null }, data: { closedAt: new Date(), closedById: userId } });
}

export async function findGuestLink(token: string) {
  return prisma.projectGuestLink.findUnique({
    where: { token },
    select: { id: true, closedAt: true, project: { select: { id: true, slug: true, title: true, removedAt: true } } },
  });
}

// Opening a link: a guest row on the link (moved to this link if they came
// through an older, closed one).
export async function joinAsGuest(token: string, userId: string): Promise<{ outcome: JoinOutcome; slug?: string }> {
  const link = await findGuestLink(token);
  if (!link || link.project.removedAt) return { outcome: "not_found" };
  const isMember = (await isRealMember(link.project.id, userId)) || (await isSiteAdmin(userId));
  const outcome = joinOutcome({ link, isMember });
  if (outcome === "join") {
    await prisma.projectGuest.upsert({
      where: { projectId_userId: { projectId: link.project.id, userId } },
      create: { projectId: link.project.id, userId, linkId: link.id },
      update: { linkId: link.id },
    });
  }
  return { outcome, slug: link.project.slug };
}
