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
  owner: { select: { name: true } },
  _count: { select: { ownershipInterests: true } },
} satisfies Prisma.ProjectSelect;

export type OpenDreamCardData = Prisma.ProjectGetPayload<{ select: typeof OPEN_DREAM_CARD_SELECT }>;

export async function listOpenDreams(opts: { take?: number; challengeId?: string } = {}): Promise<OpenDreamCardData[]> {
  return prisma.project.findMany({
    where: { ...OPEN_DREAM_WHERE, ...(opts.challengeId ? { challengeId: opts.challengeId } : {}) },
    orderBy: { openForHelpAt: "desc" },
    take: opts.take ?? 24,
    select: OPEN_DREAM_CARD_SELECT,
  });
}
