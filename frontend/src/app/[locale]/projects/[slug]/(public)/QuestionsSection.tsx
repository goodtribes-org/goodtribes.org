import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { COMMENT_TARGET, REPLY_TARGET } from "@/lib/projectConversation";
import { timeAgo } from "@/lib/timeAgo";
import { CARD, H2, H3, TEXT } from "../pageStyle";
import FaqView from "./faq/FaqView";
import CommentsView, { type CommentEntry, type CommentThread } from "./kommentarer/CommentsView";

const MAX_THREADS = 100;

// "Undrar du något?": the one place to ask or say something, which is the
// project's public conversation (lib/projectConversation.ts), and the team's
// answers to common questions (ProjectFaq).
export default async function QuestionsSection({ projectId, slug, userId, isLead }: { projectId: string; slug: string; userId: string | null; isLead: boolean }) {
  const author = { select: { id: true, name: true, image: true } } as const;
  const [t, members, top, answered, waiting] = await Promise.all([
    getTranslations("ProjectPage"),
    prisma.projectMember.findMany({ where: { projectId, role: { not: "FOLLOWER" } }, select: { userId: true } }),
    prisma.feedComment.findMany({ where: { targetType: COMMENT_TARGET, targetId: projectId, hiddenAt: null }, orderBy: { createdAt: "desc" }, take: MAX_THREADS, select: { id: true, body: true, createdAt: true, author } }),
    prisma.projectFaq.findMany({ where: { projectId, answer: { not: null } }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, question: true, answer: true } }),
    // Asked before #1064, when a question waited unseen: the leads still answer them.
    isLead ? prisma.projectFaq.findMany({ where: { projectId, answer: null }, orderBy: { createdAt: "asc" }, select: { id: true, question: true, createdAt: true, askedBy: { select: { name: true } } } }) : [],
  ]);
  const replies = top.length
    ? await prisma.feedComment.findMany({ where: { targetType: REPLY_TARGET, targetId: { in: top.map((c) => c.id) }, hiddenAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, body: true, createdAt: true, targetId: true, author } })
    : [];
  const ids = [...top, ...replies].map((c) => c.id);
  const [likeCounts, myLikes] = await Promise.all([
    ids.length ? prisma.feedLike.groupBy({ by: ["targetId"], where: { targetType: "feedComment", targetId: { in: ids } }, _count: { _all: true } }) : [],
    ids.length && userId ? prisma.feedLike.findMany({ where: { userId, targetType: "feedComment", targetId: { in: ids } }, select: { targetId: true } }) : [],
  ]);
  const team = new Set(members.map((m) => m.userId));
  const liked = new Set(myLikes.map((l) => l.targetId));
  const entry = (c: (typeof top)[number]): CommentEntry => ({
    id: c.id,
    body: c.body,
    when: timeAgo(c.createdAt),
    author: { name: c.author.name, image: c.author.image, team: team.has(c.author.id) },
    likes: likeCounts.find((l) => l.targetId === c.id)?._count._all ?? 0,
    liked: liked.has(c.id),
    mine: c.author.id === userId,
  });
  const threads: CommentThread[] = top.map((c) => ({ ...entry(c), replies: replies.filter((r) => r.targetId === c.id).map(entry) }));
  return (
    <section id="fragor" className={CARD}>
      <h2 className={H2}>{t("questionsHeading")}</h2>
      <p className={`${TEXT} mt-1`}>{t("questionsIntro")}</p>
      <CommentsView slug={slug} threads={threads} loggedIn={!!userId} loginHref={`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}#fragor`)}`} />
      {(answered.length > 0 || isLead) && (
        <div className="mt-8">
          <h3 className={`${H3} mb-3`}>{t("common")}</h3>
          <FaqView
            slug={slug}
            items={answered.map((f) => ({ id: f.id, question: f.question, answer: f.answer ?? "" }))}
            waiting={waiting.map((w) => ({ id: w.id, question: w.question, askedBy: w.askedBy?.name ?? null, when: timeAgo(w.createdAt) }))}
            canEdit={isLead}
          />
        </div>
      )}
    </section>
  );
}
