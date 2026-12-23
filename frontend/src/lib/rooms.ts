import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAiParticipantUser } from "@/lib/aiParticipant";
import type { Room } from "@prisma/client";

export async function findOrCreateDmRoom(userIdA: string, userIdB: string): Promise<string> {
  if (userIdA === userIdB) throw new Error("Cannot message yourself");

  const pairKey = [userIdA, userIdB].sort().join("_");
  const room = await prisma.room.upsert({
    where: { pairKey },
    create: {
      type: "DM",
      pairKey,
      participants: { create: [{ userId: userIdA }, { userId: userIdB }] },
    },
    update: {},
  });
  return room.id;
}

export async function createGroupRoom(creatorId: string, memberIds: string[], name?: string): Promise<string> {
  const room = await prisma.room.create({
    data: {
      type: "GROUP",
      name: name?.trim() || null,
      participants: {
        create: [
          { userId: creatorId, role: "OWNER" },
          ...memberIds.filter((id) => id !== creatorId).map((userId) => ({ userId, role: "MEMBER" as const })),
        ],
      },
    },
  });
  return room.id;
}

// Marks a room read for a user, creating the RoomParticipant roster row if it
// doesn't exist yet (project/org channel rows are lazily created on first
// read, mirroring the old ChannelReadMarker's create-on-first-mark behavior).
export async function markRoomRead(roomId: string, userId: string): Promise<Date> {
  const lastReadAt = new Date();
  await prisma.roomParticipant.upsert({
    where: { roomId_userId: { roomId, userId } },
    create: { roomId, userId, lastReadAt },
    update: { lastReadAt },
  });
  return lastReadAt;
}

/** How many messages others have written in each room since the person last read there. */
export async function unreadCounts(userId: string, roomIds: string[]): Promise<Map<string, number>> {
  if (roomIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<{ roomId: string; count: number }[]>`
    SELECT m."roomId", COUNT(*)::int AS count
    FROM "Message" m
    LEFT JOIN "RoomParticipant" p ON p."roomId" = m."roomId" AND p."userId" = ${userId}
    WHERE m."roomId" IN (${Prisma.join(roomIds)}) AND m."authorId" <> ${userId}
      AND m."hiddenAt" IS NULL AND m."deletedAt" IS NULL
      AND (p."lastReadAt" IS NULL OR m."createdAt" > p."lastReadAt")
    GROUP BY m."roomId"`;
  return new Map(rows.map((r) => [r.roomId, r.count]));
}

// Unread messages per room (DM/GROUP + project/org channels), only rooms that
// have any. Feeds the numbers in the header and in Samtal (/api/rooms/unread).
export async function getUnreadCounts(userId: string): Promise<Record<string, number>> {
  const rooms = await prisma.room.findMany({
    where: {
      OR: [
        { type: { in: ["DM", "GROUP"] }, participants: { some: { userId } } },
        { type: "PROJECT_CHANNEL", project: { removedAt: null, members: { some: { userId, role: { not: "FOLLOWER" } } } } },
        { type: "ORG_CHANNEL", organisation: { OR: [{ members: { some: { userId } } }, { ownerId: userId }] } },
      ],
    },
    select: { id: true },
  });
  return Object.fromEntries(await unreadCounts(userId, rooms.map((r) => r.id)));
}

// Live membership snapshot for chat search's access filter — DM/GROUP/
// IDEA_THREAD via RoomParticipant (the only roster those types have), plus
// PROJECT_CHANNEL/ORG_CHANNEL via the same live membership check
// getUnreadCounts uses, so a channel is searchable even before its lazy
// RoomParticipant row exists. Computed fresh on every search request
// (see searchMessages in meili.ts) rather than cached, so losing access
// to a room immediately stops surfacing its messages.
export async function getSearchableRoomIds(userId: string): Promise<string[]> {
  const [participantRooms, projectRooms, orgRooms] = await Promise.all([
    prisma.roomParticipant.findMany({
      where: { userId, room: { type: { in: ["DM", "GROUP", "IDEA_THREAD"] } } },
      select: { roomId: true },
    }),
    prisma.room.findMany({
      where: { type: "PROJECT_CHANNEL", project: { members: { some: { userId, role: { not: "FOLLOWER" } } } } },
      select: { id: true },
    }),
    prisma.room.findMany({
      where: { type: "ORG_CHANNEL", organisation: { OR: [{ members: { some: { userId } } }, { ownerId: userId }] } },
      select: { id: true },
    }),
  ]);

  return [...new Set([
    ...participantRooms.map((p) => p.roomId),
    ...projectRooms.map((r) => r.id),
    ...orgRooms.map((r) => r.id),
  ])];
}

// Adds the unread dot to each channel in a list of projects or organisations.
async function attachChannelUnread<T extends { rooms: { id: string; name: string | null }[] }>(
  groups: T[],
  userId: string
): Promise<(Omit<T, "rooms"> & { rooms: (T["rooms"][number] & { unread: boolean })[] })[]> {
  const unread = await unreadCounts(userId, groups.flatMap((g) => g.rooms.map((r) => r.id)));
  return groups.map((g) => ({ ...g, rooms: g.rooms.map((r) => ({ ...r, unread: unread.has(r.id) })) }));
}

export async function getProjectChannelGroups(userId: string) {
  const memberships = await prisma.projectMember.findMany({
    where: { userId, role: { not: "FOLLOWER" } },
    select: {
      project: {
        select: {
          id: true,
          slug: true,
          title: true,
          rooms: {
            where: { type: "PROJECT_CHANNEL" },
            orderBy: [{ pinned: "desc" }, { order: "asc" }],
            select: { id: true, name: true, pinned: true },
          },
        },
      },
    },
  });
  const groups = memberships.map((m) => m.project).filter((p) => p.rooms.length > 0);
  return attachChannelUnread(groups, userId);
}

export async function getOrgChannelGroups(userId: string) {
  const [memberships, ownedOrgs] = await Promise.all([
    prisma.organisationMember.findMany({
      where: { userId },
      select: {
        organisation: {
          select: {
            id: true,
            slug: true,
            name: true,
            rooms: {
              where: { type: "ORG_CHANNEL" },
              orderBy: [{ pinned: "desc" }, { order: "asc" }],
              select: { id: true, name: true, pinned: true },
            },
          },
        },
      },
    }),
    prisma.organisation.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        slug: true,
        name: true,
        rooms: {
          where: { type: "ORG_CHANNEL" },
          orderBy: [{ pinned: "desc" }, { order: "asc" }],
          select: { id: true, name: true, pinned: true },
        },
      },
    }),
  ]);

  const byId = new Map<
    string,
    { id: string; slug: string; name: string; rooms: { id: string; name: string | null; pinned: boolean }[] }
  >();
  memberships.forEach((m) => byId.set(m.organisation.id, m.organisation));
  ownedOrgs.forEach((o) => byId.set(o.id, o));
  const groups = [...byId.values()].filter((o) => o.rooms.length > 0);
  return attachChannelUnread(groups, userId);
}

// Users that can be @mentioned in a room, sourced from the same membership
// records that drive notification fan-out (see getNotificationRecipients in
// messages/actions.ts): RoomParticipant for DM/GROUP, ProjectMember/
// OrganisationMember for channels.
export async function getRoomMentionables(room: Room, excludeUserId: string): Promise<{ id: string; name: string | null }[]> {
  if (room.type === "DM" || room.type === "GROUP") {
    const participants = await prisma.roomParticipant.findMany({
      where: { roomId: room.id, userId: { not: excludeUserId } },
      select: { user: { select: { id: true, name: true } } },
    });
    return participants.map((p) => p.user);
  }

  if (room.type === "PROJECT_CHANNEL" && room.projectId) {
    const members = await prisma.projectMember.findMany({
      where: { projectId: room.projectId, userId: { not: excludeUserId }, role: { not: "FOLLOWER" } },
      select: { user: { select: { id: true, name: true } } },
    });
    return members.map((m) => m.user);
  }

  if (room.type === "ORG_CHANNEL" && room.organisationId) {
    const [members, org] = await Promise.all([
      prisma.organisationMember.findMany({
        where: { organisationId: room.organisationId, userId: { not: excludeUserId } },
        select: { user: { select: { id: true, name: true } } },
      }),
      prisma.organisation.findUnique({
        where: { id: room.organisationId },
        select: { ownerId: true, owner: { select: { id: true, name: true } } },
      }),
    ]);
    const byId = new Map(members.map((m) => [m.user.id, m.user]));
    if (org && org.ownerId !== excludeUserId) byId.set(org.ownerId, org.owner);
    return [...byId.values()];
  }

  // IDEA_THREAD — Idéverkstaden. AI is always mentionable (PRD 5.10: anyone
  // in the thread can type `@AI` at any point), unlike person-mentions
  // which depend on who's already posted/is a project member.
  if (room.type === "IDEA_THREAD") {
    const aiUser = await getAiParticipantUser();
    const people = room.projectId
      ? await prisma.projectMember.findMany({
          where: { projectId: room.projectId, userId: { not: excludeUserId }, role: { not: "FOLLOWER" } },
          select: { user: { select: { id: true, name: true } } },
        }).then((rows) => rows.map((r) => r.user))
      : await prisma.roomParticipant.findMany({
          where: { roomId: room.id, userId: { not: excludeUserId } },
          select: { user: { select: { id: true, name: true } } },
        }).then((rows) => rows.map((r) => r.user));
    return [aiUser, ...people];
  }

  return [];
}

export async function getNotificationRecipients(room: Room, senderId: string, threadParentId?: string): Promise<string[]> {
  if (threadParentId) {
    const [parent, repliers] = await Promise.all([
      prisma.message.findUnique({ where: { id: threadParentId }, select: { authorId: true } }),
      prisma.message.findMany({ where: { threadParentId }, select: { authorId: true }, distinct: ["authorId"] }),
    ]);
    return [
      ...new Set(
        [parent?.authorId, ...repliers.map((r) => r.authorId)].filter(
          (id): id is string => !!id && id !== senderId
        )
      ),
    ];
  }

  if (room.type === "DM" || room.type === "GROUP") {
    const participants = await prisma.roomParticipant.findMany({
      where: { roomId: room.id, userId: { not: senderId } },
      select: { userId: true },
    });
    return participants.map((p) => p.userId);
  }

  if (room.type === "PROJECT_CHANNEL" && room.projectId) {
    const members = await prisma.projectMember.findMany({
      where: { projectId: room.projectId, userId: { not: senderId } },
      select: { userId: true },
    });
    return members.map((m) => m.userId);
  }

  if (room.type === "ORG_CHANNEL" && room.organisationId) {
    const [members, org] = await Promise.all([
      prisma.organisationMember.findMany({
        where: { organisationId: room.organisationId, userId: { not: senderId } },
        select: { userId: true },
      }),
      prisma.organisation.findUnique({ where: { id: room.organisationId }, select: { ownerId: true } }),
    ]);
    const ids = new Set(members.map((m) => m.userId));
    if (org && org.ownerId !== senderId) ids.add(org.ownerId);
    return [...ids];
  }

  if (room.type === "IDEA_THREAD") {
    if (room.projectId) {
      const members = await prisma.projectMember.findMany({
        where: { projectId: room.projectId, userId: { not: senderId } },
        select: { userId: true },
      });
      return members.map((m) => m.userId);
    }
    const participants = await prisma.roomParticipant.findMany({
      where: { roomId: room.id, userId: { not: senderId } },
      select: { userId: true },
    });
    return participants.map((p) => p.userId);
  }

  return [];
}

export async function getDirectAndGroupRooms(userId: string) {
  const participations = await prisma.roomParticipant.findMany({
    where: { userId, room: { type: { in: ["DM", "GROUP"] } } },
    select: {
      lastReadAt: true,
      room: {
        select: {
          id: true,
          type: true,
          name: true,
          lastMessageAt: true,
          participants: {
            where: { userId: { not: userId } },
            select: { user: { select: { id: true, name: true, image: true } } },
          },
          messages: { where: { hiddenAt: null, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 1, select: { body: true, authorId: true } },
        },
      },
    },
    orderBy: { room: { lastMessageAt: "desc" } },
  });

  const unread = await unreadCounts(userId, participations.map((p) => p.room.id));
  return participations.map((p) => ({
    id: p.room.id,
    type: p.room.type as "DM" | "GROUP",
    name: p.room.name,
    otherUsers: p.room.participants.map((rp) => rp.user),
    lastMessage: p.room.messages[0] ?? null,
    lastMessageAt: p.room.lastMessageAt,
    unread: unread.has(p.room.id),
  }));
}
