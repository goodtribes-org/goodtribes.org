import { cache } from "react";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import { getMemberNextSteps } from "@/lib/memberNextSteps";
import { countProjectInbox } from "@/lib/projectInbox";
import { pickNow, type Now } from "@/lib/projectNowRules";
import { prisma } from "@/lib/prisma";
import { loadStartNow } from "@/lib/startNow";
import { approverIn, ownWorkWhere } from "@/lib/ownApproval";

export type NowHere = Exclude<Now, { kind: "free" }> | (Extract<Now, { kind: "free" }> & { member: boolean });

/** What this person can do in the project right now. Once per request: the first page and the overview both ask. */
export const loadProjectNow = cache(async (slug: string, userId: string | null): Promise<NowHere> => {
  const project = await prisma.project.findUniqueOrThrow({ where: { slug } });
  const [role, admin] = userId ? await Promise.all([getProjectRole(project.id, userId), isSiteAdmin(userId)]) : [null, false];
  const lead = isLeadRole(role) || admin;
  const member = !!role && role !== "FOLLOWER";
  const card = { id: true, title: true } as const;
  const own = userId ? { projectSlug: slug, assigneeId: userId } : null;
  const [review, waiting, doing, taken, handedIn, free] = await Promise.all([
    // Real leads only: a site admin passing through isn't the one people wait for.
    isLeadRole(role) && userId
      ? prisma.kanbanCard.findFirst({ where: { projectSlug: slug, column: "REVIEW", handedInAt: { not: null }, assigneeId: { not: userId }, ...((await approverIn(project.id, userId)).mayOwn ? {} : { NOT: ownWorkWhere(userId) }) }, orderBy: { handedInAt: "asc" }, select: { ...card, assignee: { select: { name: true } } } })
      : null,
    isLeadRole(role) && userId ? countProjectInbox({ id: project.id, slug }, userId) : 0,
    own && prisma.kanbanCard.findFirst({ where: { ...own, column: "DOING" }, orderBy: { updatedAt: "desc" }, select: card }),
    own && prisma.kanbanCard.findFirst({ where: { ...own, column: "TODO" }, orderBy: { updatedAt: "desc" }, select: card }),
    own && prisma.kanbanCard.findFirst({ where: { ...own, column: "REVIEW" }, orderBy: { updatedAt: "desc" }, select: card }),
    project.publishedAt && !project.removedAt ? getOpenFirstTasks(slug, userId) : [],
  ]);
  const mine = doing ?? taken;
  const open = free.find((x) => !x.full && !x.mine && x.myOffer !== "PENDING");
  // A lead carries the next step; another member first gets a task of their own size.
  const steps = member && userId && (lead || !open) && !handedIn && !review && !waiting && !mine && !project.abandonedAt
    ? await getMemberNextSteps({ project: { id: project.id, slug, phase: project.phase, joinRequestCount: 0 }, userId, isLead: lead, startNow: lead ? await loadStartNow(project, userId) : null })
    : [];
  const now = pickNow({ review: review && { id: review.id, title: review.title, by: review.assignee?.name?.split(" ")[0] ?? null }, waiting, mine, handedIn, free: open ? { id: open.id, title: open.title, time: open.time } : null, next: steps[0] ?? null });
  // The team takes tasks on the board; someone from outside reads about it on the first page.
  return now.kind === "free" ? { ...now, member } : now;
});
