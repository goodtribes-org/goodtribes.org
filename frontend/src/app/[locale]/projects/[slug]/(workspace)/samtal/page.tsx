import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { isOnePlace } from "@/lib/featureFlags";
import { getForumPlace, getTopic, mayOpenForum } from "@/lib/forum";
import { COMMENT_TARGET } from "@/lib/projectConversation";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import ForumPage, { forumMentionables } from "../../../../messages/ForumPage";
import { ProjectForumFrame } from "../../../../messages/ConversationsFrame";
import TopicView from "../../../../messages/[roomId]/TopicView";
import ForumRoom from "@/components/samtal/ForumRoom";
import StartForum from "@/components/samtal/StartForum";
import { loginToWrite } from "@/lib/forumRules";
import { LEAD, MAIN, TITLE } from "@/components/resan/styles";
import { toRow } from "../../../../messages/[roomId]/types";

// The project's forum inside the project (#1073): the same topics and the same
// rules for who reads and writes as under Samtal on the site (/messages), which
// still has them. `rum` one room's topics, `m` a topic or an answer,
// opened beside the list (ForumRoom).
type Props = { params: Promise<{ slug: string; locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "OnePlace.room" })]);
  return project ? { title: `${t("talk")} – ${project.title}` } : {};
}

export default async function ProjectForumPage({ params, searchParams }: Props) {
  const [{ slug }, sp, session] = await Promise.all([params, searchParams, auth()]);
  await notFoundUnlessVisible(slug);
  const userId = session?.user?.id ?? null;
  if (!(await isOnePlace(userId))) redirect(`/messages?project=${slug}`);
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) notFound();
  const [place, mayOpen, earlier] = await Promise.all([
    getForumPlace({ project: slug }, userId),
    mayOpenForum(project.id, userId),
    prisma.feedComment.count({ where: { targetType: COMMENT_TARGET, targetId: project.id, hiddenAt: null } }),
  ]);
  // Every project's room answers, also before anyone has made a channel.
  if (!place) {
    const t = await getTranslations("OnePlace");
    return (
      <div className="pt-3 sm:px-2 sm:pt-5">
        <h1 className={TITLE}>{t("room.talk")}</h1>
        <p className={LEAD}>{t("talkEmpty")}</p>
        <p className="m-0 mt-4">{mayOpen ? <StartForum slug={slug} /> : !userId ? <Link href={loginToWrite(slug)} className={MAIN}>{t("talk.loginWrite")}</Link> : <Link href={`/projects/${slug}/faq`} className={MAIN}>{t("now.askCta")}</Link>}</p>
        {earlier > 0 && <p className="m-0 mt-6"><Link href={`/projects/${slug}/kommentarer`} className="text-[16px] font-semibold text-[var(--c)] underline underline-offset-4">{t("talk.earlier", { count: earlier })}</Link></p>}
      </div>
    );
  }
  // Only a room of this project, and only one this person may read.
  const ids = place.rooms.map((r) => r.id);
  const roomId = one("rum");
  if (roomId && !ids.includes(roomId)) notFound();
  const wanted = one("m");
  const at = wanted ? await prisma.message.findFirst({ where: { id: wanted, roomId: { in: ids } }, select: { roomId: true } }) : null;
  const [found, marks, mentionables] = await Promise.all([
    at && wanted ? getTopic(at.roomId, wanted) : null,
    userId ? prisma.roomParticipant.findMany({ where: { userId, roomId: { in: ids } }, select: { roomId: true, lastReadAt: true } }) : [],
    forumMentionables(place, userId),
  ]);
  // Who is in the team is said where others write too.
  const writers = found ? [...new Set([found.topic, ...found.answers].map((m) => m.authorId))] : [];
  const inTeam = writers.length > 0 ? (await prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" }, userId: { in: writers } }, select: { userId: true } })).map((m) => m.userId) : [];
  return (
    <ProjectForumFrame slug={slug} readAt={Object.fromEntries(marks.map((m) => [m.roomId, m.lastReadAt.toISOString()]))}>
      {mayOpen && !place.isMember && <p className="m-0 pt-3 sm:px-2"><StartForum slug={slug} /></p>}
      <ForumRoom
        list={<ForumPage place={place} userId={userId} roomId={roomId} writing={one("nytt") !== null} show={Number(one("visa")) || 0} earlier={earlier} />}
        topic={at && found ? (
          <TopicView
            key={found.topic.id}
            place={place}
            roomId={at.roomId}
            topic={toRow(found.topic)}
            answers={found.answers.map(toRow)}
            focusId={wanted !== found.topic.id ? wanted : null}
            me={userId}
            mentionables={mentionables}
            team={inTeam.length < writers.length ? inTeam : []}
          />
        ) : null}
      />
    </ProjectForumFrame>
  );
}
