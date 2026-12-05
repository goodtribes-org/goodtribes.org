import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

// Recommendations (PRD 4i): written by someone who has worked with the person
// in a public project — both real members of it, never followers. The
// recipient decides what shows on their profile.

export const RECOMMENDATION_MAX = 800;

const realMember = { role: { not: "FOLLOWER" as const } };

// Public projects the author and the recipient both take part in.
export async function sharedProjects(authorId: string, recipientId: string) {
  if (authorId === recipientId) return [];
  return prisma.project.findMany({
    where: {
      ...PUBLIC_PROJECT_WHERE,
      AND: [
        { members: { some: { userId: authorId, ...realMember } } },
        { members: { some: { userId: recipientId, ...realMember } } },
      ],
    },
    select: { id: true, title: true },
    orderBy: { title: "asc" },
  });
}

export type RecommendationView = {
  id: string; text: string; at: Date; hidden: boolean;
  author: { id: string; name: string | null; showProfile: boolean };
  project: { slug: string; title: string } | null;
};

// What the profile shows: visible ones for everyone, hidden ones too for the
// person themself (so they can show them again). A draft's name stays private.
export async function loadRecommendations(recipientId: string, isSelf: boolean): Promise<RecommendationView[]> {
  const rows = await prisma.recommendation.findMany({
    where: { recipientId, ...(isSelf ? {} : { hiddenAt: null }) },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, text: true, createdAt: true, hiddenAt: true,
      author: { select: { id: true, name: true, showProfile: true } },
      project: { select: { slug: true, title: true, publishedAt: true, hiddenAt: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id, text: r.text, at: r.createdAt, hidden: !!r.hiddenAt, author: r.author,
    project: r.project.publishedAt && !r.project.hiddenAt ? { slug: r.project.slug, title: r.project.title } : null,
  }));
}
