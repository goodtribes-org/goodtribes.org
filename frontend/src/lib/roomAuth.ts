import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { isOnePlace } from "@/lib/featureFlags";
import { areaKey } from "@/lib/forumRules";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import type { Room } from "@prisma/client";

export type RoomAccess = {
  room: Room;
  canRead: boolean;
  canPost: boolean;
  /** Writes here without being in the project (its general room, #1073). */
  asGuest?: boolean;
};

// PROJECT_CHANNEL/ORG_CHANNEL access is always re-checked live against
// ProjectMember/OrganisationMember — RoomParticipant rows for those two
// types are a lazily-upserted roster/read-marker cache, never the source
// of truth for who can read/post. DM/GROUP rooms have no external
// membership source, so RoomParticipant IS authoritative there.
//
// A project's rooms are as open as the project: a published one's are readable
// by anyone, a draft's, a removed one's or a hidden one's only by its real
// members and site admins (#970; a draft's rooms used to be readable by link).
const isOpenProject = async (projectId: string) => (await prisma.project.count({ where: { id: projectId, ...PUBLIC_PROJECT_WHERE } })) > 0;
async function canReadProjectRooms(projectId: string, role: string | null, userId: string | null): Promise<boolean> {
  if (role && role !== "FOLLOWER") return true;
  if (await isOpenProject(projectId)) return true;
  return !!userId && isSiteAdmin(userId);
}

// userId is nullable so logged-out visitors can be checked too: a
// PROJECT_CHANNEL on a public project is readable by anyone (matching every
// other project workspace surface — updates, wiki, tasks, etc. — which are
// already public-viewable), but posting/reacting always requires an actual
// membership role, which in turn requires being logged in (one exception: the
// general room, see below).
export async function getRoomAccess(roomId: string, userId: string | null): Promise<RoomAccess | null> {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) return null;

  // DM/GROUP/AI_INTAKE all treat RoomParticipant as authoritative (unlike
  // PROJECT_CHANNEL/ORG_CHANNEL, which re-check live membership, or open
  // IDEA_THREAD, which has no membership check at all) -- AI_INTAKE is a
  // private, solo intake dialogue, not a public brainstorm, so it gets the
  // same "only participants" rule as a DM rather than IDEA_THREAD's open one.
  if (room.type === "DM" || room.type === "GROUP" || room.type === "AI_INTAKE") {
    if (!userId) return { room, canRead: false, canPost: false };
    const participant = await prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    return { room, canRead: !!participant, canPost: !!participant };
  }

  if (room.type === "PROJECT_CHANNEL") {
    if (!room.projectId) return { room, canRead: false, canPost: false };
    const role = userId ? await getProjectRole(room.projectId, userId) : null;
    // Not a member (or not logged in at all): readable when the project is.
    // What used to be a comment on a project is a topic in its general room
    // (#1073, Niklas 2026-12-30), so there anyone logged in may write too.
    if (!role || role === "FOLLOWER") {
      if (!(await isOpenProject(room.projectId))) return { room, canRead: !!userId && (await isSiteAdmin(userId)), canPost: false };
      const asGuest = !!userId && room.postingPolicy === "ALL_MEMBERS" && areaKey(room.name) === "general" && (await isOnePlace(userId));
      return { room, canRead: true, canPost: asGuest, asGuest };
    }
    const isLead = isLeadRole(role);
    const canPost = room.postingPolicy === "LEADS_ONLY" ? isLead : true;
    return { room, canRead: true, canPost };
  }

  // IDEA_THREAD — Idéverkstaden (PRD 5.10). Project-scoped threads (an
  // in-project idea session) follow the same rule as PROJECT_CHANNEL. Open
  // threads (projectId null) require only being logged in — no
  // pre-existing RoomParticipant/membership check — since anyone
  // registered can start or join a conversation in the open Idéverkstaden.
  if (room.type === "IDEA_THREAD") {
    if (room.projectId) {
      const role = userId ? await getProjectRole(room.projectId, userId) : null;
      return { room, canRead: await canReadProjectRooms(room.projectId, role, userId), canPost: !!role && role !== "FOLLOWER" };
    }
    return { room, canRead: !!userId, canPost: !!userId };
  }

  // ORG_CHANNEL — unchanged, membership-gated for reading too (not part of
  // the public activity feed, unlike PROJECT_CHANNEL).
  if (!userId || !room.organisationId) return { room, canRead: false, canPost: false };
  const [member, org] = await Promise.all([
    prisma.organisationMember.findUnique({
      where: { organisationId_userId: { organisationId: room.organisationId, userId } },
    }),
    prisma.organisation.findUnique({ where: { id: room.organisationId }, select: { ownerId: true } }),
  ]);
  const isOwner = org?.ownerId === userId;
  if (!member && !isOwner) return { room, canRead: false, canPost: false };
  const isLead = isOwner || member?.role === "ADMIN";
  const canPost = room.postingPolicy === "LEADS_ONLY" ? isLead : true;
  return { room, canRead: true, canPost };
}
