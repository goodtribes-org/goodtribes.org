import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { canViewDraft } from "@/lib/projectVisibility";
import { withoutQuestion } from "@/lib/cardAwaitingRules";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import { isLeadRole } from "@/lib/authz";
import { pageColor } from "@/lib/projectColor";
import TasksPage from "@/components/TasksPage";
import { INITIATIVE_CHECKLIST_ITEMS } from "@/lib/projectPhase";
import type { Metadata } from "next";


export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "TasksPage" }),
  ]);
  if (!project) return {};
  return { title: t("pageTitle", { projectTitle: project.title }) };
}

export default async function TasksRoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ card?: string; steg?: string; visa?: string }>;
}) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const { card: openCardId, steg, visa } = await searchParams;
  // L3a (#762): ?steg=<step key> from Resan shows that step's cards. An
  // unknown key is ignored.
  const stepFilter = steg && Object.values(INITIATIVE_CHECKLIST_ITEMS).some((items) => items.some((i) => i.key === steg)) ? steg : null;
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      storyColor: true,
      sdgGoals: true,
      ownerId: true,
      members: { include: { user: { select: { id: true, name: true, image: true } } } },
    },
  });
  if (!project) notFound();

  const session = await auth();

  const cards = await prisma.kanbanCard.findMany({
    where: { projectSlug: slug },
    orderBy: [{ column: "asc" }, { order: "asc" }],
    include: {
      createdBy: { select: { name: true, image: true } },
      assignee: { select: { id: true, name: true, image: true } },
      estimate: true,
      subtasks: { orderBy: { order: "asc" } },
      comments: {
        where: { hiddenAt: null },
        orderBy: { createdAt: "asc" },
        include: { author: { select: { id: true, name: true } } },
      },
      aiTaskRuns: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          agentType: true,
          status: true,
          outputMarkdown: true,
          attemptNumber: true,
          completedAt: true,
        },
      },
      dependencies: { select: { dependsOnId: true } },
    },
  });

  // Real membership excludes FOLLOWER — a lightweight, non-member following
  // relationship (see isRealMember in @/lib/authz) that shouldn't grant
  // write access to kanban comments/likes/claims.
  const myRole = session?.user?.id ? project.members.find((m) => m.userId === session.user!.id)?.role : undefined;
  const isMember = !!myRole && myRole !== "FOLLOWER";
  const isLead = isLeadRole(project.members.find((m) => m.userId === session?.user?.id)?.role);

  // The founder, or someone they let approve their own tasks (#1113).
  const mayOwn = isMember && (project.ownerId === session?.user?.id || !!project.members.find((m) => m.userId === session?.user?.id)?.mayApproveOwn);

  const allCommentIds = cards.flatMap((c) => c.comments.map((cm) => cm.id));
  const likes = allCommentIds.length > 0
    ? await prisma.feedLike.findMany({
        where: { targetType: "kanbanCardComment", targetId: { in: allCommentIds } },
      })
    : [];
  const likeCountByCommentId = new Map<string, number>();
  const likedByMeCommentIds = new Set<string>();
  for (const l of likes) {
    likeCountByCommentId.set(l.targetId, (likeCountByCommentId.get(l.targetId) ?? 0) + 1);
    if (session?.user?.id && l.userId === session.user.id) likedByMeCommentIds.add(l.targetId);
  }

  const allCardIds = cards.map((c) => c.id);
  const cardLikes = allCardIds.length > 0
    ? await prisma.feedLike.findMany({
        where: { targetType: "kanbanCard", targetId: { in: allCardIds } },
      })
    : [];
  const likeCountByCardId = new Map<string, number>();
  const likedByMeCardIds = new Set<string>();
  for (const l of cardLikes) {
    likeCountByCardId.set(l.targetId, (likeCountByCardId.get(l.targetId) ?? 0) + 1);
    if (session?.user?.id && l.userId === session.user.id) likedByMeCardIds.add(l.targetId);
  }

  // What a card waits for a decision about stays in the team.
  const inside = await canViewDraft(project.id, session?.user?.id ?? null);
  const cardsWithLikes = cards.map((c) => ({
    ...(inside ? c : withoutQuestion(c)),
    likeCount: likeCountByCardId.get(c.id) ?? 0,
    likedByMe: likedByMeCardIds.has(c.id),
    comments: c.comments.map((cm) => ({
      ...cm,
      likeCount: likeCountByCommentId.get(cm.id) ?? 0,
      likedByMe: likedByMeCommentIds.has(cm.id),
    })),
  }));

  const columns = {
    BACKLOG: cardsWithLikes.filter((c) => c.column === "BACKLOG"),
    TODO:    cardsWithLikes.filter((c) => c.column === "TODO"),
    DOING:   cardsWithLikes.filter((c) => c.column === "DOING"),
    REVIEW:  cardsWithLikes.filter((c) => c.column === "REVIEW"),
    DONE:    cardsWithLikes.filter((c) => c.column === "DONE"),
  };

  const members = project.members.map((m) => ({ id: m.user.id, name: m.user.name, image: m.user.image }));

  const milestones = await prisma.milestone.findMany({
    where: { projectId: project.id },
    select: { id: true, title: true, dueDate: true, status: true },
  });


  return (
    <TasksPage
      projectSlug={slug}
      project={{ title: project.title, color: pageColor(project) }}
      initialColumns={columns}
      isLoggedIn={!!session?.user?.id}
      currentUserId={session?.user?.id ?? null}
      isMember={isMember}
      isLead={isLead}
      mayOwn={mayOwn}
      members={members}
      milestones={milestones}
      openCardId={openCardId ?? null}
      stepFilter={stepFilter}
      showFree={visa === "lediga"}
    />
  );
}
