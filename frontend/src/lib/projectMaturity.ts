import { prisma } from "@/lib/prisma"

// The maturity score (0–100) behind the phase-advance prompt and the
// scaling-plan threshold. It measures what the project does, never how many
// people it has: a project can be driven alone, with others or with AI
// (beslut 6, Niklas 2026-12-11; #659). The 20 points members used to give
// went to done tasks, milestones and impact.
export type MaturityInputs = {
  doneTaskCount: number;
  completedMilestoneCount: number;
  totalTokens: number;
  fundingTotal: number;
  impactCount: number;
  contentPosts: number;
};

export function maturityBreakdown(i: MaturityInputs) {
  return {
    tasks: Math.min(i.doneTaskCount * 2, 30),
    milestones: Math.min(i.completedMilestoneCount * 10, 25),
    tokens: Math.min(i.totalTokens / 10, 15),
    funding: i.fundingTotal > 0 ? 10 : 0,
    impact: i.impactCount > 0 ? 15 : 0,
    content: Math.min(i.contentPosts, 5),
  };
}

export function maturityScore(breakdown: ReturnType<typeof maturityBreakdown>): number {
  return Math.round(Object.values(breakdown).reduce((s, v) => s + v, 0));
}

export async function calculateMaturityScore(projectSlug: string): Promise<number> {
  // Fetch the project to get its id (needed for the milestone query)
  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true, fundingCampaign: { select: { id: true } } },
  });
  if (!project) throw new Error(`Project not found: ${projectSlug}`);

  const [
    doneTaskCount,
    completedMilestoneCount,
    tokenSum,
    impactCount,
    blogCount,
    forumCount,
  ] = await Promise.all([
    prisma.kanbanCard.count({ where: { projectSlug, column: "DONE" } }),
    prisma.milestone.count({ where: { projectId: project.id, status: "done" } }),
    prisma.tokenLedger.aggregate({ where: { projectSlug }, _sum: { tokens: true } }),
    prisma.impactMetric.count({ where: { projectSlug } }),
    prisma.blogPost.count({ where: { projectSlug } }),
    prisma.message.count({ where: { room: { type: "PROJECT_CHANNEL", project: { slug: projectSlug } }, threadParentId: null } }),
  ]);

  // Funding: sum pledges via the campaign if one exists
  let fundingTotal = 0;
  if (project.fundingCampaign) {
    const pledgeSum = await prisma.fundingPledge.aggregate({
      where: { campaignId: project.fundingCampaign.id },
      _sum: { amount: true },
    });
    fundingTotal = pledgeSum._sum.amount ?? 0;
  }

  const totalTokens = tokenSum._sum.tokens ?? 0;
  const contentPosts = blogCount + forumCount;

  const breakdown = maturityBreakdown({ doneTaskCount, completedMilestoneCount, totalTokens, fundingTotal, impactCount, contentPosts });
  const score = maturityScore(breakdown);

  await prisma.projectMaturity.upsert({
    where: { projectSlug },
    update: { score, scoreBreakdown: breakdown, calculatedAt: new Date() },
    create: { projectSlug, score, scoreBreakdown: breakdown },
  });

  return score;
}
