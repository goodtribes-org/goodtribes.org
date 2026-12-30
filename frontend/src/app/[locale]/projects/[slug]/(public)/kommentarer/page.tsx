export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { timeAgo } from "@/lib/timeAgo";
import { COMMENT_TARGET, REPLY_TARGET } from "@/lib/projectConversation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import PagePanel from "../PagePanel";
import { isOnePlace } from "@/lib/featureFlags";
import { Link } from "@/i18n/navigation";
import { LEAD, MAIN, TITLE } from "@/components/resan/styles";
import TalkAside from "@/components/samtal/TalkAside";
import CommentsView, { type CommentEntry, type CommentThread } from "./CommentsView";

// Kommentarer (#386): the public conversation about a project. See
// lib/projectConversation.ts for how it is stored.

const MAX_THREADS = 100;

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectConversation" }),
  ]);
  if (!project) return {};
  return { title: t("commentsTitle", { projectTitle: project.title }) };
}

export default async function CommentsPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectConversation" })]);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      phase: true,
      legalType: true,
      members: { where: { role: { not: "FOLLOWER" } }, select: { userId: true } },
    },
  });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;

  const author = { select: { id: true, name: true, image: true } } as const;
  const top = await prisma.feedComment.findMany({
    where: { targetType: COMMENT_TARGET, targetId: project.id, hiddenAt: null },
    orderBy: { createdAt: "desc" },
    take: MAX_THREADS,
    select: { id: true, body: true, createdAt: true, author },
  });
  const replies = top.length
    ? await prisma.feedComment.findMany({
        where: { targetType: REPLY_TARGET, targetId: { in: top.map((c) => c.id) }, hiddenAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true, body: true, createdAt: true, targetId: true, author },
      })
    : [];
  const ids = [...top, ...replies].map((c) => c.id);
  const [likeCounts, myLikes] = await Promise.all([
    ids.length ? prisma.feedLike.groupBy({ by: ["targetId"], where: { targetType: "feedComment", targetId: { in: ids } }, _count: { _all: true } }) : [],
    ids.length && userId ? prisma.feedLike.findMany({ where: { userId, targetType: "feedComment", targetId: { in: ids } }, select: { targetId: true } }) : [],
  ]);
  const team = new Set(project.members.map((m) => m.userId));
  const liked = new Set(myLikes.map((l) => l.targetId));
  const toEntry = (c: (typeof top)[number]): CommentEntry => ({
    id: c.id,
    body: c.body,
    when: timeAgo(c.createdAt),
    author: { name: c.author.name, image: c.author.image, team: team.has(c.author.id) },
    likes: likeCounts.find((l) => l.targetId === c.id)?._count._all ?? 0,
    liked: liked.has(c.id),
    mine: c.author.id === userId,
  });
  const threads: CommentThread[] = top.map((c) => ({ ...toEntry(c), replies: replies.filter((r) => r.targetId === c.id).map(toEntry) }));

  // New comments are topics in the forum (#1073); these stay to be read.
  if (await isOnePlace(userId)) {
    if (threads.length === 0) redirect(`/projects/${slug}/samtal`);
    const tTalk = await getTranslations({ locale, namespace: "OnePlace.talk" });
    return (
      <>
        <div data-plain data-talk className="pt-3 sm:px-2 sm:pt-5">
          <header className="mb-2 flex flex-wrap items-start gap-x-6 gap-y-3">
            <div className="min-w-0 flex-[1_1_320px]">
              <h1 className={TITLE}>{tTalk("earlierTitle")}</h1>
              <p className={LEAD}>{tTalk("earlierIntro")}</p>
            </div>
            <Link href={`/projects/${slug}/samtal?nytt=1`} className={MAIN}>{tTalk("writeInstead")}</Link>
          </header>
          <CommentsView closed slug={slug} threads={threads} loggedIn={!!userId} loginHref="" />
        </div>
        <TalkAside slug={slug} userId={userId} />
      </>
    );
  }

  return (
    <>
        <PagePanel narrow>
          <h1 className={`${newHomeDisplayFont.className} m-0 text-3xl font-bold text-dark-slate`}>{t("commentsHeading")}</h1>
          <p className="m-0 mb-5 mt-2 text-sm text-dark-slate/60">{t("commentsIntro")}</p>
          <CommentsView slug={slug} threads={threads} loggedIn={!!userId} loginHref={`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}/kommentarer`)}`} />
        </PagePanel>
    </>
  );
}
