import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";

// "Våra medarbetare" on an organisation's page (PRD 4h). Only members who have
// chosen to be shown appear, with the public projects they take part in,
// whether they work there on the organisation's time, and the latest task
// they finished there. Their own contributions, never summed.

const PER_PERSON_PROJECTS = 4;

export type ContributorProject = {
  slug: string; title: string; phase: Exclude<ProjectPhaseValue, "SPRINT">;
  onWorkTime: boolean; latestDone: string | null;
};
export type OrgContributor = {
  id: string; name: string | null; showProfile: boolean; projects: ContributorProject[];
};

export async function loadOrgContributors(orgId: string): Promise<OrgContributor[]> {
  const members = await prisma.organisationMember.findMany({
    where: { organisationId: orgId, showOnPage: true },
    orderBy: { joinedAt: "asc" },
    select: {
      user: {
        select: {
          id: true, name: true, showProfile: true,
          projectMemberships: {
            where: { role: { not: "FOLLOWER" }, project: PUBLIC_PROJECT_WHERE },
            orderBy: { joinedAt: "desc" },
            select: { onBehalfOfOrgId: true, project: { select: { slug: true, title: true, phase: true } } },
          },
        },
      },
    },
  });

  const userIds = members.map((m) => m.user.id);
  const slugs = [...new Set(members.flatMap((m) => m.user.projectMemberships.map((pm) => pm.project.slug)))];
  const done = userIds.length && slugs.length
    ? await prisma.kanbanCard.findMany({
        where: { assigneeId: { in: userIds }, projectSlug: { in: slugs }, column: "DONE" },
        orderBy: { updatedAt: "desc" },
        distinct: ["assigneeId", "projectSlug"],
        select: { assigneeId: true, projectSlug: true, title: true },
      })
    : [];
  const latest = new Map(done.map((c) => [`${c.assigneeId}:${c.projectSlug}`, c.title]));

  return members.map(({ user }) => {
    // Work done on the organisation's time first, then the rest.
    const projects = user.projectMemberships
      .map((pm) => ({
        slug: pm.project.slug, title: pm.project.title,
        phase: toDisplayPhase(pm.project.phase as ProjectPhaseValue),
        onWorkTime: pm.onBehalfOfOrgId === orgId,
        latestDone: latest.get(`${user.id}:${pm.project.slug}`) ?? null,
      }))
      .sort((a, b) => Number(b.onWorkTime) - Number(a.onWorkTime))
      .slice(0, PER_PERSON_PROJECTS);
    return { id: user.id, name: user.name, showProfile: user.showProfile, projects };
  });
}

// The signed-in member's own choices for this organisation: whether they are
// shown, and which of their projects they work in on its time.
export async function loadMyOrgChoices(orgId: string, userId: string) {
  const membership = await prisma.organisationMember.findUnique({
    where: { organisationId_userId: { organisationId: orgId, userId } },
    select: { showOnPage: true },
  });
  if (!membership) return null;
  const projects = await prisma.projectMember.findMany({
    where: { userId, role: { not: "FOLLOWER" }, project: PUBLIC_PROJECT_WHERE },
    orderBy: { joinedAt: "desc" },
    select: { projectId: true, onBehalfOfOrgId: true, project: { select: { title: true } } },
  });
  return {
    showOnPage: membership.showOnPage,
    projects: projects.map((p) => ({
      id: p.projectId, title: p.project.title,
      onWorkTime: p.onBehalfOfOrgId === orgId,
      // Already marked for another organisation: ticking here moves it.
      otherOrg: !!p.onBehalfOfOrgId && p.onBehalfOfOrgId !== orgId,
    })),
  };
}
