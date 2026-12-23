import type { StoryPartKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getFounderWords } from "@/lib/founderWords";
import { pickStoryQuestion, SAID_ONCE } from "@/lib/storyRules";

// Hjälpen att berätta (#968): what the story has and what to ask next. The
// writes are in app/[locale]/projects/[slug]/beratta/actions.ts.

export type StoryPartView = { id: string; kind: StoryPartKind; heading: string | null; text: string; authorId: string; authorName: string | null; createdAt: Date; approved: boolean };

export async function loadStoryParts(projectId: string, { pending = false }: { pending?: boolean } = {}): Promise<StoryPartView[]> {
  const rows = await prisma.projectStoryPart.findMany({
    where: { projectId, ...(pending ? {} : { approvedAt: { not: null } }) },
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, heading: true, text: true, authorId: true, approvedAt: true, createdAt: true, author: { select: { name: true } } },
  });
  // Who we are comes first, whenever it was told; then what happened, in order.
  rows.sort((a, b) => Number(SAID_ONCE.includes(b.kind)) - Number(SAID_ONCE.includes(a.kind)));
  return rows.map(({ author, approvedAt, ...r }) => ({ ...r, authorName: author.name?.trim() || null, approved: !!approvedAt }));
}

/** The one question for this member on Hem, or null. */
export async function storyQuestionFor(projectId: string, userId: string, isLead: boolean): Promise<StoryPartKind | null> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { slug: true, description: true, storyAskAfter: true } });
  if (!project) return null;
  const now = new Date();
  // Most visits end here: asked within the last week.
  if (project.storyAskAfter && project.storyAskAfter > now) return null;
  const [words, member, parts, logged, answered, gate, report] = await Promise.all([
    getFounderWords(projectId, project.description),
    prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } }, select: { role: true, joinedAt: true } }),
    prisma.projectStoryPart.findMany({ where: { projectId }, orderBy: { createdAt: "asc" }, select: { kind: true, authorId: true, createdAt: true } }),
    prisma.interviewLogEntry.findFirst({ where: { projectSlug: project.slug }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.projectFormResponse.findFirst({ where: { form: { projectId, isInterview: true } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.phaseGateDecision.findFirst({ where: { projectId, outcome: { in: ["ADJUST", "PIVOT"] } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.impactReport.findFirst({ where: { projectId, kind: "DELIVERED", verifiedAt: { not: null } }, orderBy: { verifiedAt: "desc" }, select: { verifiedAt: true } }),
  ]);
  const said = parts.some((p) => p.kind === "JOINED" && p.authorId === userId);
  const interviews = [logged?.createdAt, answered?.createdAt].filter((d) => !!d).sort((a, b) => b.getTime() - a.getTime());
  return pickStoryQuestion({
    now,
    askAfter: project.storyAskAfter,
    isLead,
    // One written by a member and still waiting is not asked for again.
    hasDream: !!words.dream || parts.some((p) => p.kind === "DREAM"),
    hasWhy: !!words.why || parts.some((p) => p.kind === "WHY"),
    joinedAt: member && member.role !== "FOUNDER" && member.role !== "FOLLOWER" && !said ? member.joinedAt : null,
    interviewAt: interviews[0] ?? null,
    changedWayAt: gate?.createdAt ?? null,
    resultAt: report?.verifiedAt ?? null,
    last: Object.fromEntries(parts.map((p) => [p.kind, p.createdAt])),
  });
}
