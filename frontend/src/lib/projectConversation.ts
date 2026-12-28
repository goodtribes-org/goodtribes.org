import { prisma } from "@/lib/prisma";
import { PROJECT_LEAD_ROLES } from "@/lib/authz";

// The questions and comments on a project, and its FAQ (#386, one place since #1064).
//
// Kommentarer is the public conversation about a project: anyone logged in
// writes, the team answers. It reuses FeedComment — which already has
// moderation (ContentFlag + hiddenAt), likes (FeedLike) and the social rate
// limit — with targetType "project" (targetId = project id) for a comment
// and "projectComment" (targetId = the comment's id) for a reply. Comments
// on the project's own feed item use the same pair, so they show up here too.
//
// FAQ is ProjectFaq: the team's own answers. Before #1064 a visitor's question
// waited there unseen (answer = null); the leads still answer those.

export const COMMENT_TARGET = "project";
export const REPLY_TARGET = "projectComment";
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_FAQ_QUESTION = 300;
export const MAX_FAQ_ANSWER = 4000;

/** The project's leads, who get the notices about comments and questions. */
export async function projectLeadIds(projectId: string): Promise<string[]> {
  const leads = await prisma.projectMember.findMany({
    where: { projectId, role: { in: PROJECT_LEAD_ROLES } },
    select: { userId: true },
  });
  return leads.map((l) => l.userId);
}
