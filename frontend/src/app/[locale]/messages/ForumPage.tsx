import { listTopics, type ForumPlace } from "@/lib/forum";
import { TOPICS_PER_PAGE } from "@/lib/forumRules";
import { getRoomMentionables } from "@/lib/rooms";
import { prisma } from "@/lib/prisma";
import ForumView from "./ForumView";

/** The people a member can name in this forum; the same for all of its rooms. */
export async function forumMentionables(place: ForumPlace, userId: string | null) {
  if (!userId || !place.isMember) return [];
  const room = await prisma.room.findUnique({ where: { id: place.rooms[0].id } });
  return room ? getRoomMentionables(room, userId) : [];
}

// A project's topics, all of them or one room's.
export default async function ForumPage({ place, userId, roomId, writing, show, earlier = 0 }: { place: ForumPlace; userId: string | null; roomId: string | null; writing: boolean; show: number; /** Comments from before they became topics (#1073). */ earlier?: number }) {
  const take = Math.min(Math.max(show, TOPICS_PER_PAGE), 300);
  const [{ topics, more }, mentionables] = await Promise.all([
    listTopics(roomId ? [roomId] : place.rooms.map((r) => r.id), take),
    forumMentionables(place, userId),
  ]);
  return <ForumView key={`${place.kind}:${place.slug}`} place={place} topics={topics} nextShow={more ? take + TOPICS_PER_PAGE : null} roomId={roomId} me={userId} startWriting={writing} earlier={earlier} mentionables={mentionables} />;
}
