import { prisma } from "@/lib/prisma";
import { countProjectInbox, loadProjectInbox, type InboxItem } from "@/lib/projectInbox";
import { approverIn, ownWorkWhere } from "@/lib/ownApproval";

// Väntar på mig in one place (#1073): the inbox, and also tasks handed in and
// organisations that want to be a partner. The last two are for a real lead
// only: a site admin passing through isn't the one people wait for.

type Who = { id: string; name: string | null; image: string | null };
export type WaitingItem =
  | InboxItem
  | { kind: "card"; id: string; at: Date; who: Who | null; task: string; text: string | null }
  | { kind: "partner"; id: string; at: Date; who: Who; slug: string; text: string | null };

// Never one's own work, when someone else must approve it (#1113).
const handedIn = async (project: Asked["project"], me: string) => ({
  projectSlug: project.slug,
  column: "REVIEW" as const,
  // Cards mirrored from GitHub are approved there.
  source: { not: "github" },
  OR: [{ assigneeId: null }, { assigneeId: { not: me } }],
  ...((await approverIn(project.id, me)).mayOwn ? {} : { NOT: ownWorkWhere(me) }),
});
const partners = (projectId: string) => ({ projectId, status: "pending" as const, proposedBy: "org" });

type Asked = { project: { id: string; slug: string }; me: string; realLead: boolean };

export async function countWaiting({ project, me, realLead }: Asked): Promise<number> {
  const counts = await Promise.all([
    countProjectInbox(project, me),
    realLead ? prisma.kanbanCard.count({ where: await handedIn(project, me) }) : 0,
    realLead ? prisma.partnership.count({ where: partners(project.id) }) : 0,
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

export async function loadWaiting({ project, me, realLead }: Asked): Promise<WaitingItem[]> {
  const [inbox, cards, asks] = await Promise.all([
    loadProjectInbox(project, me),
    realLead ? prisma.kanbanCard.findMany({ where: await handedIn(project, me), select: { id: true, title: true, handedInAt: true, updatedAt: true, handInCommentId: true, assignee: { select: { id: true, name: true, image: true } } } }) : [],
    realLead ? prisma.partnership.findMany({ where: partners(project.id), select: { id: true, createdAt: true, description: true, organisation: { select: { id: true, name: true, slug: true, imageUrl: true } } } }) : [],
  ]);
  const said = cards.flatMap((c) => c.handInCommentId ?? []);
  const words = said.length ? new Map((await prisma.kanbanCardComment.findMany({ where: { id: { in: said }, hiddenAt: null }, select: { id: true, body: true } })).map((c) => [c.id, c.body])) : new Map<string, string>();
  const all: WaitingItem[] = [
    ...inbox,
    ...cards.map((c) => ({ kind: "card" as const, id: c.id, at: c.handedInAt ?? c.updatedAt, who: c.assignee, task: c.title, text: words.get(c.handInCommentId ?? "") ?? null })),
    ...asks.map((p) => ({ kind: "partner" as const, id: p.id, at: p.createdAt, who: { id: p.organisation.id, name: p.organisation.name, image: p.organisation.imageUrl }, slug: p.organisation.slug, text: p.description })),
  ];
  return all.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id));
}
