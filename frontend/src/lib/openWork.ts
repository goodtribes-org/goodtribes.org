import type { Prisma } from "@prisma/client";
import { isOnePlace } from "@/lib/featureFlags";
import { OPEN_FROM } from "@/lib/openWorkRules";
import { isTeamOnlyField } from "@/lib/outsideTeam";
import { prisma } from "@/lib/prisma";
import { canViewDraft } from "@/lib/projectVisibility";

export type WorkReader = {
  /** A real member or a site admin: reads everything. */
  inside: boolean;
  /** From when what is written here is open to everyone; null when nothing is. */
  openFrom: Date | null;
  /** May this person read something written then? A talk follows its first line. */
  reads: (writtenAt: Date) => boolean;
};

export const readerFor = (inside: boolean, openFrom: Date | null): WorkReader => ({ inside, openFrom, reads: (at) => inside || (!!openFrom && at >= openFrom) });

/**
 * The one rule for reasons, objections, comments and proposals: every place
 * that shows them asks here. What was written while the project was a draft
 * stays with the team when it is published, since nobody was told otherwise.
 */
export async function workReader(projectId: string, userId: string | null | undefined): Promise<WorkReader> {
  const [inside, project, onePlace] = await Promise.all([
    canViewDraft(projectId, userId),
    prisma.project.findUnique({ where: { id: projectId }, select: { publishedAt: true, removedAt: true, hiddenAt: true } }),
    isOnePlace(userId),
  ]);
  const open = onePlace && project?.publishedAt && !project.removedAt && !project.hiddenAt;
  return readerFor(inside, open ? new Date(Math.max(OPEN_FROM.getTime(), project.publishedAt!.getTime())) : null);
}

/** Votes this person may see: one that objections started follows its decision. */
export function pollsFor(reader: WorkReader): Prisma.PollWhereInput {
  if (reader.inside) return {};
  if (!reader.openFrom) return { decision: null, gateDecision: null };
  const since = { createdAt: { gte: reader.openFrom } };
  return { AND: [{ OR: [{ decision: null }, { decision: since }] }, { OR: [{ gateDecision: null }, { gateDecision: since }] }] };
}

const TEAM_ONLY = ["impactFollowup.voiceQuote", "impactFollowup.voiceWho"].filter(isTeamOnlyField);

/** Proposed changes this person may read: the leads all, everyone their own and those written in the open. */
export function proposalsFor(reader: WorkReader, userId: string | null, decides: boolean): Prisma.ProjectRevisionWhereInput {
  if (decides) return {};
  const or: Prisma.ProjectRevisionWhereInput[] = [];
  if (userId) or.push({ authorId: userId });
  if (reader.openFrom) or.push({ createdAt: { gte: reader.openFrom }, hiddenAt: null, ...(reader.inside ? {} : { field: { notIn: TEAM_ONLY } }) });
  // Said outright: an empty OR inside an AND is dropped and would let everything through.
  return or.length ? { OR: or } : { id: { in: [] } };
}

/** Threads on the documents' fields. whole: may comment there, and so reads them all. */
export function threadsFor(reader: WorkReader, whole: boolean): Prisma.FieldCommentWhereInput | null {
  if (whole) return {};
  return reader.openFrom ? { createdAt: { gte: reader.openFrom }, field: { notIn: TEAM_ONLY } } : null;
}
