import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { createNotification } from "@/lib/notify";
import { deleteDocument } from "@/lib/meili";
import { logStewardship } from "@/lib/stewardship";
import { PROJECTS_LIST_TAG, MEMBERS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
import { DELETED_NAME, deletedEmail, ownedProjectFate } from "@/lib/accountDeletionRules";

// Steg 16 (#569): "Radera mitt konto". A user row can't simply be deleted —
// tokens, votes, cards and decisions point at it, and Project.owner is
// Restrict — and it mustn't take other people's projects with it. So:
// 1. every project the person owns is passed on, deleted (a lone draft) or
//    marked as looking for a new owner (ownedProjectFate);
// 2. the person's own data is wiped and the row kept as "Raderat konto".
const REASON = "Ägarens konto raderades";

export async function deleteAccountFor(userId: string): Promise<{ transferred: number; deleted: number; abandoned: number }> {
  const agents = await agentUserIds();
  const owned = await prisma.project.findMany({ where: { ownerId: userId }, select: { id: true, slug: true, title: true, publishedAt: true } });
  const out = { transferred: 0, deleted: 0, abandoned: 0 };

  for (const project of owned) {
    const [members, holdings, ledgerRows, moneyRows] = await Promise.all([
      prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" }, userId: { not: userId }, user: { deletedAt: null } }, select: { userId: true, joinedAt: true } }),
      prisma.tokenLedger.groupBy({ by: ["userId"], where: { projectSlug: project.slug }, _sum: { tokens: true } }),
      prisma.tokenLedger.count({ where: { projectSlug: project.slug } }),
      prisma.moneyPost.count({ where: { projectId: project.id } }),
    ]);
    const tokens = new Map(holdings.map((h) => [h.userId, h._sum.tokens ?? 0]));
    const candidates = members.filter((m) => !agents.has(m.userId)).map((m) => ({ userId: m.userId, joinedAt: m.joinedAt, tokens: tokens.get(m.userId) ?? 0 }));
    const fate = ownedProjectFate({ candidates, isDraft: !project.publishedAt, hasTokenHistory: ledgerRows + moneyRows > 0 });

    if (fate.kind === "transfer") {
      await prisma.$transaction(async (tx) => {
        await tx.project.update({ where: { id: project.id }, data: { ownerId: fate.toUserId, abandonedAt: null } });
        await tx.projectMember.update({ where: { projectId_userId: { projectId: project.id, userId: fate.toUserId } }, data: { role: "FOUNDER" } });
        await logStewardship({ project, kind: "TRANSFERRED", actorId: null, fromUserId: userId, toUserId: fate.toUserId, reason: REASON }, tx);
      });
      await createNotification({ userId: fate.toUserId, type: "ownership_transferred", title: `Du är nu ägare av ${project.title}`, body: "Den tidigare ägaren har raderat sitt konto.", url: `/projects/${project.slug}` });
      out.transferred++;
    } else if (fate.kind === "delete") {
      await logStewardship({ project, kind: "DELETED", actorId: null, fromUserId: userId, reason: REASON });
      await prisma.project.delete({ where: { id: project.id } });
      void deleteDocument("projects", `project-${project.slug}`);
      void deleteDocument("projects", `project-${project.slug}__en`);
      out.deleted++;
    } else {
      // The row stays owned by "Raderat konto" until someone takes it over
      // through the existing "söker ny ägare" flow.
      await prisma.project.update({ where: { id: project.id }, data: { abandonedAt: new Date() } });
      await logStewardship({ project, kind: "ABANDONED", actorId: null, fromUserId: userId, reason: REASON });
      out.abandoned++;
    }
  }

  // The person's own data. Rows that record what they did (tokens, votes,
  // cards, decisions) keep pointing at the anonymous row.
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId } }),
    prisma.account.deleteMany({ where: { userId } }),
    prisma.projectMember.deleteMany({ where: { userId } }),
    prisma.projectGuest.deleteMany({ where: { userId } }),
    prisma.projectVisit.deleteMany({ where: { userId } }),
    prisma.projectOwnershipInterest.deleteMany({ where: { userId } }),
    prisma.notification.deleteMany({ where: { userId } }),
    // Min dag (#1044) and Min resa are the person's own, in their own words.
    prisma.dayChoice.deleteMany({ where: { userId } }),
    prisma.dayPlan.deleteMany({ where: { userId } }),
    prisma.journeyNote.deleteMany({ where: { userId } }),
    // Their own assistants (#590) and admin API keys (#588) stop at once.
    prisma.oAuthToken.updateMany({ where: { connection: { userId }, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.assistantConnection.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.oAuthCode.deleteMany({ where: { userId } }),
    prisma.apiKey.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        name: DELETED_NAME,
        journeyWish: null,
        email: deletedEmail(userId),
        emailVerified: null,
        image: null,
        country: null,
        bio: null,
        lookingFor: null,
        socialLinks: {},
        availability: null,
        showProfile: false,
        digestOptIn: false,
        weeklyTasksOptIn: false,
        siteRole: "USER",
        deletedAt: new Date(),
      },
    }),
  ]);
  void deleteDocument("members", `member-${userId}`);
  invalidateListCache(PROJECTS_LIST_TAG);
  invalidateListCache(MEMBERS_LIST_TAG);
  return out;
}
