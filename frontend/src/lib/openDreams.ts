import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { MAX_OPEN_DREAMS } from "@/lib/openDreamRules";

// Öppen för hjälp (#619). Rules in openDreamRules.ts.

export class OpenDreamLimitError extends Error {
  constructor() {
    super(`Du har redan ${MAX_OPEN_DREAMS} delade drömmar som ingen annan har gått med i. Vänta tills någon hakar på, eller ta bort en.`);
    this.name = "OpenDreamLimitError";
  }
}

// Public, open for help and in the Dröm phase: what /ideas and a challenge list.
export const OPEN_DREAM_WHERE = {
  ...PUBLIC_PROJECT_WHERE,
  openForHelpAt: { not: null },
  phase: { in: ["IDEA", "SPRINT"] },
} satisfies Prisma.ProjectWhereInput;

// Someone's open dreams that no other real person has joined yet (agents
// and followers don't count). This is what MAX_OPEN_DREAMS caps.
export async function countLonelyOpenDreams(userId: string): Promise<number> {
  const agents = [...(await agentUserIds())];
  return prisma.project.count({
    where: {
      ownerId: userId,
      openForHelpAt: { not: null },
      removedAt: null,
      archivedAt: null,
      members: { none: { userId: { notIn: [userId, ...agents] }, role: { not: "FOLLOWER" } } },
    },
  });
}

export async function assertOpenDreamRoom(userId: string): Promise<void> {
  if ((await countLonelyOpenDreams(userId)) >= MAX_OPEN_DREAMS) throw new OpenDreamLimitError();
}

export const OPEN_DREAM_CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  imageUrl: true,
  sdgGoals: true,
  openForHelpAt: true,
  abandonedAt: true,
  challengeFeaturedAt: true,
  owner: { select: { name: true } },
  _count: { select: { ownershipInterests: true } },
} satisfies Prisma.ProjectSelect;

export type OpenDreamCardData = Prisma.ProjectGetPayload<{ select: typeof OPEN_DREAM_CARD_SELECT }>;

type ListOpts = { take?: number; skip?: number; challengeId?: string; fundingCallId?: string; sdg?: number; q?: string; seeksDriver?: boolean };

function listWhere(opts: ListOpts): Prisma.ProjectWhereInput {
  return {
    ...OPEN_DREAM_WHERE,
    ...(opts.challengeId ? { challengeId: opts.challengeId } : {}),
    ...(opts.fundingCallId ? { dreamFundingCallId: opts.fundingCallId } : {}),
    ...(opts.sdg ? { sdgGoals: { has: opts.sdg } } : {}),
    ...(opts.seeksDriver ? { abandonedAt: { not: null } } : {}),
    // AND, so the search can never replace a filter that also uses OR.
    ...(opts.q ? { AND: [{ OR: (["title", "summary", "description"] as const).map((k) => ({ [k]: { contains: opts.q, mode: "insensitive" as const } })) }] } : {}),
  };
}

// Newest first; on a challenge the organisation's featured answers lead.
export async function listOpenDreams(opts: ListOpts = {}): Promise<OpenDreamCardData[]> {
  return prisma.project.findMany({
    where: listWhere(opts),
    orderBy: opts.challengeId ? [{ challengeFeaturedAt: { sort: "desc", nulls: "last" } }, { openForHelpAt: "desc" }] : { openForHelpAt: "desc" },
    take: opts.take ?? 24,
    skip: opts.skip ?? 0,
    select: OPEN_DREAM_CARD_SELECT,
  });
}

export async function countOpenDreams(opts: ListOpts = {}): Promise<number> {
  return prisma.project.count({ where: listWhere(opts) });
}

// Every public answer to a challenge (#620): the open dreams and the ones
// someone has taken on or closed since. The organisation's featured first.
export async function listChallengeAnswers(challengeId: string, take = 100): Promise<OpenDreamCardData[]> {
  return prisma.project.findMany({
    where: { ...PUBLIC_PROJECT_WHERE, challengeId },
    orderBy: [{ challengeFeaturedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take,
    select: OPEN_DREAM_CARD_SELECT,
  });
}

// The public dreams shared to a funding call (#620), open or taken on since.
// Application projects (Project.fundingCallId) are private drafts and never here.
export async function listCallDreams(fundingCallId: string, take = 100): Promise<OpenDreamCardData[]> {
  return prisma.project.findMany({
    where: { ...PUBLIC_PROJECT_WHERE, dreamFundingCallId: fundingCallId },
    orderBy: { createdAt: "desc" },
    take,
    select: OPEN_DREAM_CARD_SELECT,
  });
}
