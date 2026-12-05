import { prisma } from "@/lib/prisma";
import { isSiteAdmin } from "@/lib/authz";
import { hasOrgRole, ORG_LEAD_ROLES } from "@/lib/org-authz";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { pulseStatus, type PulseStatus } from "@/lib/yourTribe";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";

// An organisation's goals (PRD 4g). A goal gathers projects the organisation
// started (Project.orgId) or supports (an active Partnership); it owns none
// of them. Status is the projects' pulse — read from what actually happens
// in them — and nothing is ever summed across a goal.

export async function canManageOrgGoals(org: { id: string; ownerId: string }, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  if (org.ownerId === userId) return true;
  if (await hasOrgRole(org.id, userId, ORG_LEAD_ROLES)) return true;
  return isSiteAdmin(userId);
}

// Projects a goal may hold: public ones the organisation started or supports.
export async function linkableProjects(orgId: string) {
  return prisma.project.findMany({
    where: {
      ...PUBLIC_PROJECT_WHERE,
      OR: [{ orgId }, { partnerships: { some: { organisationId: orgId, status: "active" } } }],
    },
    select: { id: true, title: true, orgId: true },
    orderBy: { title: "asc" },
  });
}

export type GoalProject = {
  id: string; slug: string; title: string; phase: Exclude<ProjectPhaseValue, "SPRINT">;
  pulse: PulseStatus; started: boolean; latestUpdate: { title: string; at: Date } | null;
};
export type OrgGoal = {
  id: string; title: string; why: string | null; targetYear: number | null;
  lead: { id: string; name: string | null } | null; status: PulseStatus; projects: GoalProject[];
};

const PULSE_RANK: Record<PulseStatus, number> = { moving: 0, slowing: 1, still: 2 };

// The goal shows its most worrying project: one standing still is worth
// seeing at the top. A goal with no projects yet counts as still.
export function goalStatus(projects: { pulse: PulseStatus }[]): PulseStatus {
  return projects.reduce<PulseStatus>((worst, p) => (PULSE_RANK[p.pulse] > PULSE_RANK[worst] ? p.pulse : worst), projects.length ? "moving" : "still");
}

export async function loadOrgGoals(orgId: string, now = Date.now()): Promise<OrgGoal[]> {
  const goals = await prisma.organisationGoal.findMany({
    where: { organisationId: orgId },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, title: true, why: true, targetYear: true,
      lead: { select: { id: true, name: true } },
      projects: {
        where: { project: PUBLIC_PROJECT_WHERE },
        orderBy: { addedAt: "asc" },
        select: { project: { select: { id: true, slug: true, title: true, phase: true, orgId: true } } },
      },
    },
  });
  const projects = goals.flatMap((g) => g.projects.map((p) => p.project));
  const ids = [...new Set(projects.map((p) => p.id))];
  const slugs = [...new Set(projects.map((p) => p.slug))];

  const [events, posts] = ids.length
    ? await Promise.all([
        prisma.activityEvent.groupBy({ by: ["projectId"], where: { projectId: { in: ids } }, _max: { createdAt: true } }),
        prisma.blogPost.findMany({
          where: { projectSlug: { in: slugs } },
          orderBy: { createdAt: "desc" },
          distinct: ["projectSlug"],
          select: { projectSlug: true, title: true, createdAt: true },
        }),
      ])
    : [[], []];
  const lastEvent = new Map(events.map((e) => [e.projectId, e._max.createdAt]));
  const lastPost = new Map(posts.map((p) => [p.projectSlug, p]));

  return goals.map((g) => {
    const list: GoalProject[] = g.projects.map(({ project: p }) => {
      const post = lastPost.get(p.slug) ?? null;
      const candidates = [lastEvent.get(p.id) ?? null, post?.createdAt ?? null].filter((d): d is Date => !!d);
      const lastAt = candidates.length ? new Date(Math.max(...candidates.map((d) => d.getTime()))) : null;
      return {
        id: p.id, slug: p.slug, title: p.title,
        phase: toDisplayPhase(p.phase as ProjectPhaseValue),
        pulse: pulseStatus(lastAt, now),
        started: p.orgId === orgId,
        latestUpdate: post ? { title: post.title, at: post.createdAt } : null,
      };
    });
    return { id: g.id, title: g.title, why: g.why, targetYear: g.targetYear, lead: g.lead, status: goalStatus(list), projects: list };
  });
}
