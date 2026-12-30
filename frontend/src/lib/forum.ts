import { cache } from "react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRoomAccess } from "@/lib/roomAuth";
import { unreadCounts } from "@/lib/rooms";
import { isRealMember } from "@/lib/authz";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { pageColor } from "@/lib/projectColor";
import { toProxyUrl } from "@/lib/storageUrl";
import { areaKey, TOPICS_PER_PAGE, topicLines } from "@/lib/forumRules";

// The forum (#970, Niklas: "tanken är att allt ska vara öppet"): a project's
// channels read as one list of topics with answers. Reading follows the
// project (lib/roomAuth.ts); an organisation's rooms stay with its members.

const VISIBLE = { hiddenAt: null } as const;
const AUTHOR = { select: { id: true, name: true, image: true } } as const;
export const MESSAGE_INCLUDE = {
  author: AUTHOR,
  reactions: { select: { emoji: true, userId: true } },
  attachments: { select: { id: true, key: true, name: true, mimeType: true, size: true } },
  _count: { select: { threadReplies: { where: VISIBLE } } },
} as const;

export type ForumListItem = {
  kind: "project" | "org";
  slug: string;
  name: string;
  image: string | null;
  color: string;
  latest: string | null;
  rooms: { id: string; unread: number; readAt: string | null }[];
};

const LIST_ROOMS = {
  orderBy: [{ pinned: "desc" }, { order: "asc" }],
  select: {
    id: true,
    lastMessageAt: true,
    messages: { where: { threadParentId: null, hiddenAt: null, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 1, select: { title: true, body: true, createdAt: true } },
  },
} satisfies Prisma.RoomFindManyArgs;

/** The projects and organisations a person belongs to, the one with the newest message first. */
export const getForumList = cache(async (userId: string): Promise<ForumListItem[]> => {
  const [projects, orgs] = await Promise.all([
    prisma.project.findMany({
      where: { members: { some: { userId, role: { not: "FOLLOWER" } } }, removedAt: null },
      select: { slug: true, title: true, logoUrl: true, storyColor: true, sdgGoals: true, rooms: { where: { type: "PROJECT_CHANNEL" }, ...LIST_ROOMS } },
    }),
    prisma.organisation.findMany({
      where: { OR: [{ members: { some: { userId } } }, { ownerId: userId }] },
      select: { slug: true, name: true, imageUrl: true, rooms: { where: { type: "ORG_CHANNEL" }, ...LIST_ROOMS } },
    }),
  ]);
  const all = [
    ...projects.map((p) => ({ kind: "project" as const, slug: p.slug, name: p.title, image: p.logoUrl, color: pageColor(p), rooms: p.rooms })),
    ...orgs.map((o) => ({ kind: "org" as const, slug: o.slug, name: o.name, image: o.imageUrl, color: "#12486C", rooms: o.rooms })),
  ].filter((x) => x.rooms.length > 0);
  const roomIds = all.flatMap((x) => x.rooms.map((r) => r.id));
  const [unread, marks] = await Promise.all([
    unreadCounts(userId, roomIds),
    prisma.roomParticipant.findMany({ where: { userId, roomId: { in: roomIds } }, select: { roomId: true, lastReadAt: true } }),
  ]);
  const readAt = new Map(marks.map((m) => [m.roomId, m.lastReadAt.toISOString()]));
  return all
    .map((x) => {
      const newest = x.rooms.flatMap((r) => r.messages).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      const at = newest ? Math.max(...x.rooms.filter((r) => r.messages.length > 0).map((r) => r.lastMessageAt.getTime())) : 0;
      return {
        at,
        item: {
          kind: x.kind, slug: x.slug, name: x.name, image: x.image ? toProxyUrl(x.image) : null, color: x.color,
          latest: newest ? topicLines(newest).heading || null : null,
          rooms: x.rooms.map((r) => ({ id: r.id, unread: unread.get(r.id) ?? 0, readAt: readAt.get(r.id) ?? null })),
        },
      };
    })
    .sort((a, b) => b.at - a.at || a.item.name.localeCompare(b.item.name, "sv"))
    .map((x) => x.item);
});

export type ForumPlace = {
  kind: "project" | "org";
  projectId: string | null;
  organisationId: string | null;
  slug: string;
  name: string;
  image: string | null;
  color: string;
  /** Anyone can read it, without an account. */
  open: boolean;
  isMember: boolean;
  people: { id: string; name: string | null; image: string | null }[];
  rooms: { id: string; name: string | null; canPost: boolean }[];
};

/** The forum `by` belongs to, with the rooms this person may read; null when there is nothing for them to see. */
export async function getForumPlace(by: { project: string } | { org: string } | { roomId: string }, userId: string | null): Promise<ForumPlace | null> {
  let where: { projectId: string } | { organisationId: string };
  if ("roomId" in by) {
    const room = await prisma.room.findUnique({ where: { id: by.roomId }, select: { projectId: true, organisationId: true } });
    if (room?.projectId) where = { projectId: room.projectId };
    else if (room?.organisationId) where = { organisationId: room.organisationId };
    else return null;
  } else {
    const found = "project" in by
      ? await prisma.project.findUnique({ where: { slug: by.project }, select: { id: true } })
      : await prisma.organisation.findUnique({ where: { slug: by.org }, select: { id: true } });
    if (!found) return null;
    where = "project" in by ? { projectId: found.id } : { organisationId: found.id };
  }
  const isProject = "projectId" in where;
  const roomRows = await prisma.room.findMany({
    where: { ...where, type: isProject ? "PROJECT_CHANNEL" : "ORG_CHANNEL" },
    orderBy: [{ pinned: "desc" }, { order: "asc" }],
    select: { id: true, name: true },
  });
  const access = await Promise.all(roomRows.map((r) => getRoomAccess(r.id, userId)));
  const rooms = roomRows.map((r, i) => ({ ...r, canRead: !!access[i]?.canRead, canPost: !!userId && !!access[i]?.canPost })).filter((r) => r.canRead).map(({ id, name, canPost }) => ({ id, name, canPost }));
  if (rooms.length === 0) return null;

  if ("projectId" in where) {
    const id = where.projectId;
    const [p, open, isMember, people] = await Promise.all([
      prisma.project.findUniqueOrThrow({ where: { id }, select: { slug: true, title: true, logoUrl: true, storyColor: true, sdgGoals: true } }),
      prisma.project.count({ where: { id, ...PUBLIC_PROJECT_WHERE } }),
      userId ? isRealMember(id, userId) : false,
      prisma.projectMember.findMany({ where: { projectId: id, role: { not: "FOLLOWER" }, user: { NOT: { email: { endsWith: ".invalid" } } } }, orderBy: { joinedAt: "asc" }, take: 5, select: { user: AUTHOR } }),
    ]);
    return { kind: "project", projectId: id, organisationId: null, slug: p.slug, name: p.title, image: p.logoUrl ? toProxyUrl(p.logoUrl) : null, color: pageColor(p), open: open > 0, isMember, people: people.map((m) => m.user), rooms };
  }
  const id = where.organisationId;
  const o = await prisma.organisation.findUniqueOrThrow({ where: { id }, select: { slug: true, name: true, imageUrl: true, members: { take: 5, select: { user: AUTHOR } } } });
  return { kind: "org", projectId: null, organisationId: id, slug: o.slug, name: o.name, image: o.imageUrl ? toProxyUrl(o.imageUrl) : null, color: "#12486C", open: false, isMember: true, people: o.members.map((m) => m.user), rooms };
}

export type TopicRow = {
  id: string;
  roomId: string;
  title: string | null;
  body: string;
  deleted: boolean;
  createdAt: string;
  author: { id: string; name: string | null; image: string | null };
  answers: number;
  hearts: number;
  hasFiles: boolean;
  lastAt: string;
  lastById: string;
};

/** Someone may start this project's forum: it has no general room yet, and they could write in one. */
export async function mayOpenForum(projectId: string, userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const rooms = await prisma.room.findMany({ where: { projectId, type: "PROJECT_CHANNEL" }, select: { name: true } });
  if (rooms.some((r) => areaKey(r.name) === "general")) return false;
  if (await isRealMember(projectId, userId)) return true;
  return (await prisma.project.count({ where: { id: projectId, ...PUBLIC_PROJECT_WHERE } })) > 0;
}

/** The room anyone may write in, as every project has had from its start since lib/createProject.ts. */
export async function generalRoomId(projectId: string): Promise<string> {
  const rooms = await prisma.room.findMany({ where: { projectId, type: "PROJECT_CHANNEL" }, orderBy: { order: "asc" }, select: { id: true, name: true } });
  const found = rooms.find((r) => areaKey(r.name) === "general");
  if (found) return found.id;
  const name = "allmänt";
  return (await prisma.room.upsert({ where: { projectId_name: { projectId, name } }, create: { type: "PROJECT_CHANNEL", projectId, name, postingPolicy: "ALL_MEMBERS", order: 0 }, update: {}, select: { id: true } })).id;
}

/** The topics of some rooms, the one with the newest message first. */
export async function listTopics(roomIds: string[], take = TOPICS_PER_PAGE): Promise<{ topics: TopicRow[]; more: boolean }> {
  if (roomIds.length === 0) return { topics: [], more: false };
  // A deleted post is left out, unless there are answers to it.
  const order = await prisma.$queryRaw<{ id: string; lastAt: Date; lastById: string }[]>`
    SELECT m.id, COALESCE(r."createdAt", m."createdAt") AS "lastAt", COALESCE(r."authorId", m."authorId") AS "lastById"
    FROM "Message" m
    LEFT JOIN LATERAL (
      SELECT "createdAt", "authorId" FROM "Message" a
      WHERE a."threadParentId" = m.id AND a."hiddenAt" IS NULL AND a."deletedAt" IS NULL
      ORDER BY a."createdAt" DESC LIMIT 1
    ) r ON true
    WHERE m."roomId" IN (${Prisma.join(roomIds)}) AND m."threadParentId" IS NULL AND m."hiddenAt" IS NULL
      AND (m."deletedAt" IS NULL OR r."createdAt" IS NOT NULL)
    ORDER BY 2 DESC, m.id LIMIT ${take + 1}`;
  const page = order.slice(0, take);
  const rows = await prisma.message.findMany({
    where: { id: { in: page.map((o) => o.id) } },
    select: {
      id: true, roomId: true, title: true, body: true, deletedAt: true, createdAt: true, author: AUTHOR,
      reactions: { select: { userId: true } },
      _count: { select: { threadReplies: { where: { hiddenAt: null, deletedAt: null } }, attachments: true } },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const topics = page.flatMap((o) => {
    const r = byId.get(o.id);
    if (!r) return [];
    return [{
      id: r.id, roomId: r.roomId, title: r.title, body: r.body, deleted: !!r.deletedAt, createdAt: r.createdAt.toISOString(), author: r.author,
      answers: r._count.threadReplies, hearts: new Set(r.reactions.map((x) => x.userId)).size, hasFiles: r._count.attachments > 0,
      lastAt: o.lastAt.toISOString(), lastById: o.lastById,
    }];
  });
  return { topics, more: order.length > take };
}

/** A topic with its answers. `messageId` may be one of the answers (a link from a notification). */
export async function getTopic(roomId: string, messageId: string) {
  const hit = await prisma.message.findFirst({ where: { id: messageId, roomId }, select: { id: true, threadParentId: true } });
  if (!hit) return null;
  const topicId = hit.threadParentId ?? hit.id;
  const [topic, answers] = await Promise.all([
    prisma.message.findFirst({ where: { id: topicId, roomId, ...VISIBLE }, include: MESSAGE_INCLUDE }),
    prisma.message.findMany({ where: { threadParentId: topicId, roomId, ...VISIBLE }, include: MESSAGE_INCLUDE, orderBy: { createdAt: "asc" } }),
  ]);
  return topic ? { topic, answers } : null;
}
