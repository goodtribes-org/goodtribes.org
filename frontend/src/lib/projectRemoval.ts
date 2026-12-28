import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { deleteDocument, indexDocuments } from "@/lib/meili";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
import { cleanReason, removalOutcome } from "@/lib/projectRemovalRules";
import { logStewardship } from "@/lib/stewardship";

// Steg 15 (#563): taking a project away. See projectRemovalRules.ts for the
// rule; this is the database side. A removed project is filtered out of every
// public surface by PUBLIC_PROJECT_WHERE and 404s for anyone but its real
// members and site admins (notFoundUnlessVisible).

export type RemoveResult = { ok: true; outcome: "deleted" | "removed" } | { error: "not_found" | "not_allowed" | "reason_required" };

async function otherRealMembers(projectId: string, ownerId: string) {
  const agents = await agentUserIds();
  const rows = await prisma.projectMember.findMany({
    where: { projectId, role: { not: "FOLLOWER" }, userId: { not: ownerId } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId).filter((id) => !agents.has(id));
}

export async function takeProjectAway(p: { slug: string; userId: string; byAdmin: boolean; reason?: string | null }): Promise<RemoveResult> {
  const project = await prisma.project.findUnique({
    where: { slug: p.slug },
    select: { id: true, slug: true, title: true, ownerId: true, publishedAt: true, removedAt: true },
  });
  if (!project) return { error: "not_found" };
  if (p.byAdmin) {
    if (!(await isSiteAdmin(p.userId))) return { error: "not_allowed" };
  } else if (project.ownerId !== p.userId && !(await hasProjectRole(project.id, p.userId, ["FOUNDER"]))) {
    return { error: "not_allowed" };
  }
  const reason = cleanReason(p.reason);
  if (p.byAdmin && !reason) return { error: "reason_required" };
  if (project.removedAt) return { ok: true, outcome: "removed" };

  const others = await otherRealMembers(project.id, project.ownerId);
  // Money that is written down stays, just like tokens (lib/money.ts).
  const hasTokenHistory = (await prisma.tokenLedger.count({ where: { projectSlug: project.slug } })) + (await prisma.moneyPost.count({ where: { projectId: project.id } })) > 0;
  const outcome = removalOutcome({ isDraft: !project.publishedAt, otherMembers: others.length, hasTokenHistory, byAdmin: p.byAdmin });

  // The log row outlives the project (plain columns), so a deletion is traceable too.
  await logStewardship({ project, kind: outcome === "delete" ? "DELETED" : "REMOVED", actorId: p.userId, fromUserId: project.ownerId, reason, byAdmin: p.byAdmin });
  if (outcome === "delete") {
    await prisma.project.delete({ where: { id: project.id } });
  } else {
    await prisma.project.update({
      where: { id: project.id },
      data: { removedAt: new Date(), removedById: p.userId, removedReason: reason },
    });
    const notify = [...new Set([project.ownerId, ...others])].filter((id) => id !== p.userId);
    for (const userId of notify) {
      await createNotification({
        userId,
        type: "project_removed",
        title: `${project.title} har tagits bort`,
        body: "Projektet syns inte längre för andra, men inget är raderat. Ägaren kan återställa det.",
        url: `/projects/${project.slug}`,
      });
    }
  }
  void deleteDocument("projects", `project-${project.slug}`);
  void deleteDocument("projects", `project-${project.slug}__en`);
  invalidateListCache(PROJECTS_LIST_TAG);
  return { ok: true, outcome: outcome === "delete" ? "deleted" : "removed" };
}

/** The owner, a founder or a site admin may undo a removal. */
export async function canRestoreProject(project: { id: string; ownerId: string }, userId: string): Promise<boolean> {
  if (project.ownerId === userId) return true;
  if (await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) return true;
  return isSiteAdmin(userId);
}

export async function restoreProject(slug: string, userId: string): Promise<{ ok: true } | { error: "not_found" | "not_allowed" }> {
  const project = await prisma.project.findUnique({
    where: { slug },
    include: { translations: { where: { locale: "en" }, select: { title: true, description: true } } },
  });
  if (!project || !project.removedAt) return { error: "not_found" };
  if (!(await canRestoreProject(project, userId))) return { error: "not_allowed" };

  await prisma.project.update({ where: { id: project.id }, data: { removedAt: null, removedById: null, removedReason: null } });
  await logStewardship({ project, kind: "RESTORED", actorId: userId, byAdmin: !(project.ownerId === userId || (await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES))) });
  // Back in search if it's public (a draft stays out until it's published).
  if (project.publishedAt && !project.hiddenAt) {
    const base = { type: "project", url: `/projects/${slug}`, phase: project.phase, sdgGoals: project.sdgGoals };
    void indexDocuments("projects", [
      { ...base, id: `project-${slug}`, title: project.title, description: project.description ?? "", locale: "sv" },
      ...project.translations.map((tr) => ({ ...base, id: `project-${slug}__en`, title: tr.title, description: tr.description ?? "", locale: "en" })),
    ]);
  }
  invalidateListCache(PROJECTS_LIST_TAG);
  return { ok: true };
}
