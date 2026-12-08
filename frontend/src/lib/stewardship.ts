import type { Prisma, StewardshipEventKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Steg 17 (#565): the log of who passed a project on, took it away, restored
// or deleted it, and why (ProjectStewardshipEvent). Written next to each of
// those actions; read under the timeline and on site-admin's project page.

type Db = typeof prisma | Prisma.TransactionClient;

export async function logStewardship(
  data: {
    project: { id: string; slug: string; title: string };
    kind: StewardshipEventKind;
    actorId: string | null;
    fromUserId?: string | null;
    toUserId?: string | null;
    reason?: string | null;
    byAdmin?: boolean;
  },
  db: Db = prisma,
) {
  await db.projectStewardshipEvent.create({
    data: {
      projectId: data.project.id,
      projectSlug: data.project.slug,
      projectTitle: data.project.title,
      kind: data.kind,
      actorId: data.actorId,
      fromUserId: data.fromUserId ?? null,
      toUserId: data.toUserId ?? null,
      reason: data.reason ?? null,
      byAdmin: data.byAdmin ?? false,
    },
  });
}

export type StewardshipEntry = {
  id: string;
  kind: StewardshipEventKind;
  at: Date;
  actor: string | null;
  from: string | null;
  to: string | null;
  reason: string | null;
  byAdmin: boolean;
};

/** Newest first, with names (a deleted user shows as null). */
export async function getStewardshipHistory(projectId: string, take = 50): Promise<StewardshipEntry[]> {
  const rows = await prisma.projectStewardshipEvent.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take });
  const ids = [...new Set(rows.flatMap((r) => [r.actorId, r.fromUserId, r.toUserId]).filter((x): x is string => !!x))];
  const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const name = (id: string | null) => (id ? users.find((u) => u.id === id)?.name ?? null : null);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    at: r.createdAt,
    actor: name(r.actorId),
    from: name(r.fromUserId),
    to: name(r.toUserId),
    reason: r.reason,
    byAdmin: r.byAdmin,
  }));
}
