import { prisma } from "@/lib/prisma";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { canCommentOnFields } from "@/lib/fieldComments";
import type { ProposableEntity } from "@/lib/proposableFields";
import { agentUserIds } from "@/lib/aiAgents";
import { proposalsFor, threadsFor, workReader } from "@/lib/openWork";
import { countByField, type PendingCount } from "@/lib/pendingWorkRules";

// Det som väntar per fas (#597): proposed changes and open comment threads
// for a project, as the viewer may see them. Leads and site admins see every
// proposal, others their own, and everyone what was written in the open
// (lib/openWork.ts).
// entity: one document's fields only. hideAgents: leave out GoodTribes' own
// suggestions (#596), on pages that show them in a box next to the field.
export async function loadPendingWork(
  projectId: string,
  viewerId: string | null,
  { entity, hideAgents = false }: { entity?: string; hideAgents?: boolean } = {},
): Promise<{ byField: Map<string, PendingCount>; seeAll: boolean; seesComments: boolean }> {
  const [isLead, admin, whole, reader] = await Promise.all([
    viewerId ? hasProjectRole(projectId, viewerId, PROJECT_LEAD_ROLES) : false,
    viewerId ? isSiteAdmin(viewerId) : false,
    viewerId ? canCommentOnFields(projectId, viewerId, entity as ProposableEntity | undefined) : false,
    workReader(projectId, viewerId),
  ]);
  const threadsWhere = threadsFor(reader, whole);
  const seesComments = !!threadsWhere;
  const seeAll = isLead || admin;
  const fieldWhere = entity ? { field: { startsWith: `${entity}.` } } : {};
  const [proposals, threads] = await Promise.all([
    prisma.projectRevision.findMany({
      where: {
        projectId, status: "PENDING", ...fieldWhere,
        ...(hideAgents ? { authorId: { notIn: [...(await agentUserIds())] } } : {}),
        AND: [proposalsFor(reader, viewerId, seeAll)],
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, field: true },
    }),
    threadsWhere
      ? prisma.fieldComment.findMany({
          where: { AND: [{ projectId, parentId: null, resolvedAt: null, hiddenAt: null, ...fieldWhere }, threadsWhere] },
          orderBy: { createdAt: "asc" },
          select: { id: true, field: true },
        })
      : Promise.resolve([]),
  ]);
  return { byField: countByField(proposals, threads), seeAll, seesComments };
}
