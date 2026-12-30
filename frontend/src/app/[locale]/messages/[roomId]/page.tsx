export const dynamic = "force-dynamic";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import { getForumList, getForumPlace, getTopic, MESSAGE_INCLUDE } from "@/lib/forum";
import { isOnePlace } from "@/lib/featureFlags";
import { getRoomAccess } from "@/lib/roomAuth";
import { getRoomMentionables } from "@/lib/rooms";
import ForumPage, { forumMentionables } from "../ForumPage";
import { RoomShell } from "./RoomShell";
import TopicView from "./TopicView";
import { toRow } from "./types";

// A room by its address. In the forum: its topics, or the topic a link points
// to (?m=<message>, and ?thread=<topic> in older notifications). Otherwise a
// private conversation.
export default async function RoomPage({ params, searchParams }: { params: Promise<{ roomId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ roomId }, sp, session] = await Promise.all([params, searchParams, auth()]);
  const userId = session?.user?.id ?? null;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);

  const access = await getRoomAccess(roomId, userId);
  if (!access) notFound();
  if (!access.canRead) {
    // Private rooms stay closed: log in, or a 404 for someone who isn't in it.
    if (!userId) redirect("/login");
    notFound();
  }

  if (access.room.type === "PROJECT_CHANNEL" || access.room.type === "ORG_CHANNEL") {
    const place = await getForumPlace({ roomId }, userId);
    if (!place) notFound();
    // Someone who writes from outside has the project's own page for it (#1073).
    if (place.kind === "project" && !place.isMember && (await isOnePlace(userId))) redirect(`/projects/${place.slug}/samtal?rum=${roomId}${one("m") ?? one("thread") ? `&m=${one("m") ?? one("thread")}` : ""}`);
    const wanted = one("m") ?? one("thread");
    const found = wanted ? await getTopic(roomId, wanted) : null;
    if (!found) return <ForumPage place={place} userId={userId} roomId={roomId} writing={one("nytt") !== null} show={Number(one("visa")) || 0} />;
    return (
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
    );
  }

  const isPrivate = access.room.type === "DM" || access.room.type === "GROUP";
  const [messages, participants, mentionables, forums] = await Promise.all([
    prisma.message.findMany({ where: { roomId, hiddenAt: null }, include: MESSAGE_INCLUDE, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.roomParticipant.findMany({ where: { roomId }, select: { userId: true, lastReadAt: true, user: { select: { id: true, name: true, image: true } } } }),
    userId ? getRoomMentionables(access.room, userId) : [],
    userId && isPrivate ? getForumList(userId) : [],
  ]);
  return (
    <RoomShell
      key={roomId}
      room={{
        id: access.room.id,
        type: access.room.type,
        name: access.room.name,
        postingPolicy: access.room.postingPolicy,
        otherUsers: isPrivate ? participants.filter((p) => p.userId !== userId).map((p) => p.user) : [],
        participants: participants.map((p) => ({ userId: p.userId, lastReadAt: p.lastReadAt.toISOString() })),
      }}
      initialMessages={messages.reverse().map(toRow)}
      currentUserId={userId}
      canPost={!!userId && access.canPost}
      mentionables={mentionables}
      canCarry={forums.length > 0}
    />
  );
}
