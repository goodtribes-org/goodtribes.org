import { agentUserIds } from "@/lib/aiAgents";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { githubWorkCounts } from "@/lib/githubWork";
import { prisma } from "@/lib/prisma";
import { earlierIds } from "@/lib/teamRoomRules";

const PERSON = { id: true, name: true, image: true, bio: true, showProfile: true, deletedAt: true, skills: { select: { skill: { select: { name: true } } }, take: 8 } } as const;

/** What the Teamet pages read about the people in a project (#1073). No e-mail, and nothing a person hides. */
export async function loadTeamRoom(slug: string, userId: string | null) {
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, ownerId: true, founderVeto: true, legalType: true, archivedAt: true,
      members: { select: { role: true, mayApproveOwn: true, joinedAt: true, user: { select: PERSON } } },
      neededSkills: { orderBy: { addedAt: "asc" }, select: { form: true, duration: true, note: true, skill: { select: { id: true, name: true } } } },
    },
  });
  if (!project) return null;
  const [role, admin, agents, sums, done, github] = await Promise.all([
    userId ? getProjectRole(project.id, userId) : null,
    userId ? isSiteAdmin(userId) : false,
    agentUserIds(),
    prisma.tokenLedger.groupBy({ by: ["userId"], where: { projectSlug: slug }, _sum: { tokens: true } }),
    prisma.kanbanCard.findMany({ where: { projectSlug: slug, column: "DONE", assigneeId: { not: null } }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, assigneeId: true } }),
    githubWorkCounts({ id: project.id, slug }),
  ]);
  const tokens = new Map(sums.map((s) => [s.userId, Math.max(0, s._sum.tokens ?? 0)]));
  const cards = Map.groupBy(done, (c) => c.assigneeId!);
  const team = new Set(project.members.filter((m) => m.role !== "FOLLOWER").map((m) => m.user.id));
  const worked = [...[...tokens].filter(([, n]) => n > 0).map(([id]) => id), ...cards.keys(), ...github.byUser.keys()];
  const earlier = await prisma.user.findMany({ where: { id: { in: earlierIds(worked, team, agents) }, deletedAt: null }, select: PERSON });
  const work = (id: string) => ({ tokens: tokens.get(id) ?? 0, cards: cards.get(id) ?? [], done: (cards.get(id)?.length ?? 0) + (github.byUser.get(id) ?? 0) });
  return { project, role, member: !!role && role !== "FOLLOWER", lead: isLeadRole(role) || admin, agents, tokens, team, earlier: earlier.sort((a, b) => work(b.id).tokens - work(a.id).tokens), work };
}
export type TeamRoomData = NonNullable<Awaited<ReturnType<typeof loadTeamRoom>>>;
export type TeamPerson = TeamRoomData["earlier"][number];
