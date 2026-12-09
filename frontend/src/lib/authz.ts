import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import type { SiteRole, ProjectRole } from "@prisma/client";

export type { ProjectRole };

export const PROJECT_LEAD_ROLES: ProjectRole[] = ["FOUNDER", "ADMIN"];

export const requireOwnerOrAdmin = (projectId: string, userId: string) =>
  hasProjectRole(projectId, userId, PROJECT_LEAD_ROLES);

// Plain-string convenience for display-only checks against a role value
// already fetched from Prisma (typed `string`, not the ProjectRole union).
export function isLeadRole(role: string | null | undefined): boolean {
  return !!role && (PROJECT_LEAD_ROLES as readonly string[]).includes(role);
}

// Memoized per request (React cache): a page, its layout and the helpers
// they call all ask for the same role — one query instead of several.
// Outside a React render (e.g. plain scripts) it's just the function.
export const getProjectRole = cache(async (projectId: string, userId: string): Promise<ProjectRole | null> => {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  return (member?.role as ProjectRole | undefined) ?? null;
});

export async function hasProjectRole(
  projectId: string,
  userId: string,
  allowed: ProjectRole[]
): Promise<boolean> {
  const role = await getProjectRole(projectId, userId);
  return role !== null && allowed.includes(role);
}

// Throws for Server Actions/route handlers that should hard-stop on
// unauthorized access. Prefer hasProjectRole() for page components deciding
// what to render. Site admins/owners bypass project-level checks by default,
// since the site level exists to intervene when a project breaks the rules —
// pass { allowSiteAdmin: false } to opt out for a specific call site.
export async function requireProjectRole(
  projectId: string,
  userId: string,
  allowed: ProjectRole[],
  opts: { allowSiteAdmin?: boolean } = {}
): Promise<void> {
  const { allowSiteAdmin = true } = opts;
  if (await hasProjectRole(projectId, userId, allowed)) return;
  if (allowSiteAdmin && (await isSiteAdmin(userId))) return;
  throw new Error("Forbidden");
}

export function isSiteAdminRole(siteRole: SiteRole | null | undefined): boolean {
  return siteRole === "ADMIN" || siteRole === "OWNER";
}

export function isSiteOwnerRole(siteRole: SiteRole | null | undefined): boolean {
  return siteRole === "OWNER";
}

// Re-fetches the User row rather than trusting a possibly-stale session —
// prefer this over session.user.siteRole for anything destructive.
// Memoized per request, same as getProjectRole.
export const isSiteAdmin = cache(async (userId: string): Promise<boolean> => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { siteRole: true } });
  return isSiteAdminRole(user?.siteRole);
});

export async function isSiteOwner(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { siteRole: true } });
  return isSiteOwnerRole(user?.siteRole);
}

export async function requireSiteAdmin(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !isSiteAdminRole(user.siteRole)) {
    throw new Error("Forbidden");
  }
  return user;
}

// The common opener for every site-admin server action: get the session,
// require site-admin, hand back the admin's own userId for audit fields
// (reviewedById, executedById, etc). Every call site that used to hand-roll
// this only ever needed the id, never the rest of the user row.
export async function requireAdminSession(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Forbidden");
  await requireSiteAdmin(session.user.id);
  return session.user.id;
}

// Granskningsrådet (PRD 5.53) — a community-elected, term-limited body,
// deliberately separate from siteRole (Stiftelsen staff, see 5.54's
// mandate separation). Modeled directly on isSiteAdmin/requireSiteAdmin.
export async function isCouncilMember(userId: string): Promise<boolean> {
  const membership = await prisma.reviewCouncilMember.findFirst({
    where: { userId, termEnd: { gt: new Date() } },
  });
  return !!membership;
}

export async function requireCouncilMember(userId: string): Promise<void> {
  if (!(await isCouncilMember(userId))) throw new Error("Forbidden");
}

// Ethics review of flagged projects (PRD 5.53) is authorized for either
// site-admin staff (existing capability, kept per 5.54's appeals-backstop
// role) or a currently-serving council member.
export async function canReviewEthicsFlags(userId: string): Promise<boolean> {
  return (await isSiteAdmin(userId)) || (await isCouncilMember(userId));
}

export async function requireEthicsReviewer(userId: string): Promise<void> {
  if (!(await canReviewEthicsFlags(userId))) throw new Error("Forbidden");
}

// True if Granskningsrådet has resolved a project_ban against this user for
// this specific project (PRD 5.53/5.55) — checked before creating a new
// ProjectMember row (join-request approval, invite acceptance) so a banned
// user can't simply rejoin.
export async function isExcludedFromProject(userId: string, projectId: string): Promise<boolean> {
  const banned = await prisma.exclusionCase.findFirst({
    where: { reportedUserId: userId, projectId, status: "resolved", decision: "project_ban" },
  });
  return !!banned;
}

// Real membership excludes FOLLOWER — a lightweight, non-member
// following relationship that shouldn't grant write access to project
// features (kanban comments, etc).
export async function isRealMember(projectId: string, userId: string): Promise<boolean> {
  const role = await getProjectRole(projectId, userId);
  return role !== null && role !== "FOLLOWER";
}

// A non-member who self-claimed an openToPublic micro-task gets limited
// write access (comment/like/subtasks) on that specific card only, without
// becoming a project member.
export function isCardClaimant(
  card: { assigneeId: string | null; openToPublic: boolean },
  userId: string
): boolean {
  return card.openToPublic && card.assigneeId === userId;
}

// True if userId is the sole remaining founder on this project — used to
// block removing/demoting the last founder (a project can have any number
// of equal-authority founders; this only fires when exactly one remains).
export async function isLastFounder(projectId: string, userId: string): Promise<boolean> {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (!member || member.role !== "FOUNDER") return false;

  const founderCount = await prisma.projectMember.count({
    where: { projectId, role: "FOUNDER" },
  });
  return founderCount <= 1;
}

// Who may write a project's own content (the Idé page's texts, canvas, market
// scan, interview guide and the drafts behind them): its leads, and site
// admins, who help projects along (#581). Decisions stay with the team: gate
// decisions, "Klar" on a step (moves cards and pays tokens) and anything about
// members or money keep their own lead-only checks.
export async function canEditProjectContent(projectId: string, userId: string): Promise<boolean> {
  if (await hasProjectRole(projectId, userId, PROJECT_LEAD_ROLES)) return true;
  return isSiteAdmin(userId);
}
