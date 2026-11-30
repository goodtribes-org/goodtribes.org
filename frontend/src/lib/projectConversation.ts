import { prisma } from "@/lib/prisma";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";

// Kommentarer and FAQ on a project (#386).
//
// Kommentarer is the public conversation about a project: anyone logged in
// writes, the team answers. It reuses FeedComment — which already has
// moderation (ContentFlag + hiddenAt), likes (FeedLike) and the social rate
// limit — with targetType "project" (targetId = project id) for a comment
// and "projectComment" (targetId = the comment's id) for a reply. Comments
// on the project's own feed item use the same pair, so they show up here too.
//
// FAQ is ProjectFaq: answered questions are public; a visitor's question
// waits (answer = null) for the project's leads.

export const COMMENT_TARGET = "project";
export const REPLY_TARGET = "projectComment";
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_FAQ_QUESTION = 300;
export const MAX_FAQ_ANSWER = 4000;

/** The counts in the project's menu row. */
export async function getProjectMenuCounts(projectId: string): Promise<{ comments: number; faq: number }> {
  const top = await prisma.feedComment.findMany({
    where: { targetType: COMMENT_TARGET, targetId: projectId, hiddenAt: null },
    select: { id: true },
  });
  const [replies, faq] = await Promise.all([
    top.length
      ? prisma.feedComment.count({ where: { targetType: REPLY_TARGET, targetId: { in: top.map((c) => c.id) }, hiddenAt: null } })
      : Promise.resolve(0),
    prisma.projectFaq.count({ where: { projectId, answer: { not: null } } }),
  ]);
  return { comments: top.length + replies, faq };
}

/** The project's leads, who get the notices about comments and questions. */
export async function projectLeadIds(projectId: string): Promise<string[]> {
  const leads = await prisma.projectMember.findMany({
    where: { projectId, role: { in: PROJECT_LEAD_ROLES } },
    select: { userId: true },
  });
  return leads.map((l) => l.userId);
}
