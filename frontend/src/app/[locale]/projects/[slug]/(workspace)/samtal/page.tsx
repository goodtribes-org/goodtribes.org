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
import { DISPLAY } from "../../pageStyle";
import { toRow } from "../../../../messages/[roomId]/types";

// The project's forum inside the project (#1073): the same topics and the same
// rules for who reads and writes as under Samtal on the site (/messages), which
// still has them. `rum` one room's topics, `m` a topic or an answer.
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
      <div className="mx-auto max-w-[760px] pb-4 pt-3">
        <h1 className={`${DISPLAY} text-[30px] font-semibold leading-tight tracking-[-.01em] text-dark-slate`}>{t("room.talk")}</h1>
        <p className="mt-2 text-[17px] leading-relaxed text-dark-slate/80">{t("talkEmpty")}</p>
        <Link href={`/projects/${slug}/faq`} className="mt-4 inline-flex min-h-12 items-center rounded-2xl bg-[var(--c)] px-6 text-base font-semibold text-white hover:brightness-90">{t("now.askCta")}</Link>
      </div>
    );
  }
  // Only a room of this project, and only one this person may read.
  const roomId = one("rum");
  if (roomId && !place.rooms.some((r) => r.id === roomId)) notFound();
  const wanted = roomId ? one("m") : null;
  const found = roomId && wanted ? await getTopic(roomId, wanted) : null;
  return (
    <ProjectForumFrame slug={slug}>
      {roomId && found ? (
        <TopicView
          key={found.topic.id}
          place={place}
          roomId={roomId}
          topic={toRow(found.topic)}
          answers={found.answers.map(toRow)}
          focusId={wanted !== found.topic.id ? wanted : null}
          me={userId}
          mentionables={await forumMentionables(place, userId)}
        />
      ) : (
        <ForumPage place={place} userId={userId} roomId={roomId} writing={one("nytt") !== null} show={Number(one("visa")) || 0} />
      )}
    </ProjectForumFrame>
  );
}
