import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { isOnePlace } from "@/lib/featureFlags";
import { getForumPlace, getTopic } from "@/lib/forum";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import ForumPage, { forumMentionables } from "../../../../messages/ForumPage";
import { ProjectForumFrame } from "../../../../messages/ConversationsFrame";
import TopicView from "../../../../messages/[roomId]/TopicView";
import ForumRoom from "@/components/samtal/ForumRoom";
import { LEAD, TITLE } from "@/components/resan/styles";
import { MAIN } from "@/components/uppgifter/TaskRoomBar";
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
  const place = await getForumPlace({ project: slug }, userId);
  // Every project's room answers, also before anyone has made a channel.
  if (!place) {
    const t = await getTranslations("OnePlace");
    return (
      <div className="pt-3 sm:px-2 sm:pt-5">
        <h1 className={TITLE}>{t("room.talk")}</h1>
        <p className={LEAD}>{t("talkEmpty")}</p>
        <Link href={`/projects/${slug}/faq`} className={`${MAIN} mt-4`}>{t("now.askCta")}</Link>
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
  return (
    <ProjectForumFrame slug={slug} readAt={Object.fromEntries(marks.map((m) => [m.roomId, m.lastReadAt.toISOString()]))}>
      <ForumRoom
        list={<ForumPage place={place} userId={userId} roomId={roomId} writing={one("nytt") !== null} show={Number(one("visa")) || 0} />}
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
          />
        ) : null}
      />
    </ProjectForumFrame>
  );
}
