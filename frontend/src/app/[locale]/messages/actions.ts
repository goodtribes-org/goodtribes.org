"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getProjectRole, isLeadRole, isRealMember } from "@/lib/authz";
import { isOnePlace } from "@/lib/featureFlags";
import { getRoomAccess } from "@/lib/roomAuth";
import { publishToRoom, publishToUser } from "@/lib/redis";
import { getAiParticipantUser } from "@/lib/aiParticipant";
import { triggerDreamReply } from "@/lib/dreamReply";
import { triggerAiThreadReply } from "@/lib/aiThreadReply";
import { guardSocialAction } from "@/lib/socialActionGuard";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { indexMessage, deleteDocument, searchMessages } from "@/lib/meili";
import {
  findOrCreateDmRoom,
  createGroupRoom,
  markRoomRead as markRoomReadDb,
  getRoomMentionables,
  getNotificationRecipients,
  getSearchableRoomIds,
} from "@/lib/rooms";
import { areaName, cleanTitle, topicLines, withTitle } from "@/lib/forumRules";
import { generalRoomId, mayOpenForum, MESSAGE_INCLUDE } from "@/lib/forum";
import { projectLeadIds } from "@/lib/projectConversation";
import { htmlToPreviewText } from "@/lib/renderBody";
import { sanitizeMessage } from "@/lib/sanitizeHtml";
import { FALLBACK_CARD_CATEGORY } from "@/lib/projectAgentRules";
import { createCard } from "../projects/[slug]/(workspace)/kanban/actions";
import type { Room, RoomPostingPolicy } from "@prisma/client";

const isForumRoom = (room: Room) => room.type === "PROJECT_CHANNEL" || room.type === "ORG_CHANNEL";

function assertValidBody(body: string, hasAttachments = false) {
  const stripped = body.replace(/<[^>]*>/g, "").trim();
  if ((!stripped && !hasAttachments) || body.length > 10_000) throw new Error("Invalid message");
}

// Mention nodes are serialized by RichTextEditor's Mention extension as
// <span data-type="mention" data-id="...">@Name</span>. Extracted IDs are
// never trusted as-is — the caller must intersect them with the room's
// actual mentionable users before notifying anyone.
function extractMentionedUserIds(body: string): string[] {
  const ids = new Set<string>();
  const re = /<span[^>]*data-type="mention"[^>]*>/g;
  const idRe = /data-id="([^"]+)"/;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body))) {
    const idMatch = idRe.exec(match[0]);
    if (idMatch) ids.add(idMatch[1]);
  }
  return [...ids];
}

function buildNotificationCopy(room: Room, senderName: string, body: string, isThread: boolean, topicTitle: string | null) {
  const preview = body.replace(/<[^>]*>/g, "").trim();
  const trimmed = preview.length > 120 ? `${preview.slice(0, 120)}…` : preview;

  if (room.type === "DM") {
    return { title: `Nytt meddelande från ${senderName}`, body: trimmed };
  }
  if (room.type === "GROUP") {
    return { title: `Nytt meddelande i ${room.name ?? "gruppen"}`, body: `${senderName}: ${trimmed}` };
  }
  if (isForumRoom(room) && topicTitle) {
    return isThread
      ? { title: `Nytt svar: ${topicTitle}`, body: `${senderName}: ${trimmed}` }
      : { title: topicTitle, body: `${senderName} skrev i forumet${room.name ? `, ${areaName(room.name)}` : ""}` };
  }
  const label = room.name ? `#${room.name}` : room.type === "ORG_CHANNEL" ? "arbetsrummet" : "kanalen";
  return {
    title: isThread ? `Nytt svar i tråd i ${label}` : `Nytt meddelande i ${label}`,
    body: `${senderName} skrev ett meddelande`,
  };
}

export async function sendRoomMessage(
  roomId: string,
  rawBody: string,
  threadParentId?: string,
  attachmentFileIds?: string[],
  // A topic's heading in the forum (#970); ignored anywhere else.
  topicTitle?: string
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;
  const body = sanitizeMessage(rawBody);

  const access = await getRoomAccess(roomId, userId);
  if (!access?.canPost) throw new Error("Forbidden");
  const heading = isForumRoom(access.room) && !threadParentId ? cleanTitle(topicTitle ?? "") || null : null;
  assertValidBody(body, (attachmentFileIds?.length ?? 0) > 0 || !!heading);

  // An answer belongs to a top-level message in this very room.
  const parent = threadParentId
    ? await prisma.message.findFirst({ where: { id: threadParentId, roomId, threadParentId: null, hiddenAt: null }, select: { title: true, body: true } })
    : null;
  if (threadParentId && !parent) throw new Error("Not found");

  // Someone from outside writes as they used to comment: at that pace, and without files.
  if (access.asGuest && attachmentFileIds?.length) throw new Error("Forbidden");
  const guard = await guardSocialAction(userId, access.asGuest ? "comment" : "message");
  if (!guard.ok) throw new Error(guard.error);

  const message = await prisma.message.create({
    data: { roomId, authorId: userId, title: heading, body, threadParentId },
    include: {
      author: { select: { id: true, name: true, image: true } },
      reactions: { select: { emoji: true, userId: true } },
      _count: { select: { threadReplies: true } },
    },
  });

  let attachments: { id: string; key: string; name: string; mimeType: string; size: number }[] = [];
  if (attachmentFileIds?.length) {
    // ownerId + messageId:null guards against attaching someone else's file,
    // or re-attaching a file that's already linked to a different message.
    await prisma.file.updateMany({
      where: { id: { in: attachmentFileIds }, ownerId: userId, messageId: null },
      data: { messageId: message.id },
    });
    attachments = await prisma.file.findMany({
      where: { messageId: message.id },
      select: { id: true, key: true, name: true, mimeType: true, size: true },
    });
  }
  const messageWithAttachments = { ...message, attachments };

  void indexMessage({
    id: message.id,
    roomId,
    body: htmlToPreviewText(withTitle({ title: heading, body })),
    authorName: session.user.name ?? "Någon",
    createdAt: Math.floor(message.createdAt.getTime() / 1000),
  });

  await runProactiveModeration({
    targetType: "Message",
    targetId: message.id,
    authorId: userId,
    text: withTitle({ title: heading, body }).replace(/<[^>]*>/g, " "),
    url: `/messages/${roomId}`,
  });

  await prisma.room.update({ where: { id: roomId }, data: { lastMessageAt: new Date() } });

  // Lazily create/refresh the sender's own roster row for channel types so
  // they never see their own just-sent message flagged unread. Open
  // IDEA_THREAD rooms (Idéverkstaden, no project) have no external
  // membership source — RoomParticipant is the only roster, so the first
  // post from a new participant registers them here too.
  const isOpenIdeaThread = access.room.type === "IDEA_THREAD" && !access.room.projectId;
  if ((access.room.type === "PROJECT_CHANNEL" && !access.asGuest) || access.room.type === "ORG_CHANNEL" || isOpenIdeaThread) {
    await markRoomReadDb(roomId, userId);
  }

  publishToRoom(roomId, { type: "created", message: messageWithAttachments });

  const senderName = session.user.name ?? "Någon";
  const rawMentionIds = extractMentionedUserIds(body);
  let mentionedIds: string[] = [];
  if (rawMentionIds.length > 0) {
    const mentionables = await getRoomMentionables(access.room, userId);
    const validIds = new Set(mentionables.map((u) => u.id));
    mentionedIds = rawMentionIds.filter((id) => validIds.has(id));
  }

  if (access.room.type === "IDEA_THREAD" && mentionedIds.length > 0) {
    const aiUser = await getAiParticipantUser();
    if (mentionedIds.includes(aiUser.id)) {
      // Fire-and-forget: the triggering message is already saved/published
      // above, the AI's reply arrives moments later over the same SSE
      // channel. Safe because this app runs as a persistent Node server,
      // not a serverless function that tears down after the response.
      void triggerAiThreadReply(access.room, userId);
    }
  }

  // AI_INTAKE (Paket E): auto-replies to every message, no @AI mention
  // needed — it's a solo dialogue with the AI, not a multi-person thread
  // where a mention picks it out of the crowd.
  // A Drömsamtal (an AI_INTAKE room with a DreamConversation row) gets the
  // structured coach instead of the older Idéverkstaden intake prompt.
  if (access.room.type === "AI_INTAKE") {
    const isDream = await prisma.dreamConversation.count({ where: { roomId: access.room.id } });
    if (isDream) void triggerDreamReply(access.room, userId);
    else void triggerAiThreadReply(access.room, userId);
  }

  // Deep-links straight to the message that triggered the notification —
  // ?m opens/scrolls to it, ?thread additionally opens the right thread
  // panel first since replies aren't visible in the main list at all.
  const messageUrl = threadParentId
    ? `/messages/${roomId}?thread=${threadParentId}&m=${message.id}`
    : `/messages/${roomId}?m=${message.id}`;

  // A topic from outside goes to the leads, as a comment did, not to everyone who follows.
  const audience = access.asGuest && !threadParentId && access.room.projectId
    ? (await projectLeadIds(access.room.projectId)).filter((id) => id !== userId)
    : await getNotificationRecipients(access.room, userId, threadParentId);
  const recipients = audience.filter((id) => !mentionedIds.includes(id));
  if (recipients.length > 0) {
    const { title, body: notifBody } = buildNotificationCopy(access.room, senderName, body, !!threadParentId, heading ?? (parent ? topicLines(parent).heading || null : null));
    const type = threadParentId ? "room_thread_reply" : "room_message";
    await prisma.notification
      .createMany({
        data: recipients.map((recipientId) => ({
          userId: recipientId,
          type,
          title,
          body: notifBody,
          url: messageUrl,
        })),
      })
      .catch(() => {});
    const createdAt = new Date().toISOString();
    for (const recipientId of recipients) {
      publishToUser(recipientId, {
        type: "notification",
        notification: { id: crypto.randomUUID(), type, title, body: notifBody, url: messageUrl, read: false, createdAt },
      });
    }
  }

  if (mentionedIds.length > 0) {
    const preview = body.replace(/<[^>]*>/g, "").trim();
    const trimmed = preview.length > 120 ? `${preview.slice(0, 120)}…` : preview;
    const title = `${senderName} nämnde dig`;
    await prisma.notification
      .createMany({
        data: mentionedIds.map((recipientId) => ({
          userId: recipientId,
          type: "room_mention",
          title,
          body: trimmed,
          url: messageUrl,
        })),
      })
      .catch(() => {});
    const createdAt = new Date().toISOString();
    for (const recipientId of mentionedIds) {
      publishToUser(recipientId, {
        type: "notification",
        notification: { id: crypto.randomUUID(), type: "room_mention", title, body: trimmed, url: messageUrl, read: false, createdAt },
      });
    }
  }

  for (const id of new Set([...recipients, ...mentionedIds])) {
    publishToUser(id, { type: "room-message", roomId });
  }

  revalidatePath("/messages");
  revalidatePath(`/messages/${roomId}`);
  revalidatePath("/feed");

  return messageWithAttachments;
}

/** The first topic in a project that has no general room yet (#1073). */
export async function openForum(slug: string): Promise<{ ok: true } | { error: true }> {
  const userId = (await auth())?.user?.id;
  const project = userId ? await prisma.project.findUnique({ where: { slug }, select: { id: true } }) : null;
  if (!userId || !project || !(await isOnePlace(userId)) || !(await mayOpenForum(project.id, userId))) return { error: true };
  if (!(await guardSocialAction(userId, "comment")).ok) return { error: true };
  await generalRoomId(project.id);
  return { ok: true };
}

// Ephemeral, DB-free signal — mirrors the sprint canvas broadcast pattern in
// redis.ts. A throttled call from the composer on every keystroke would be
// wasteful, so the client only calls this at most once every couple of
// seconds; expiry (and thus "stopped typing") is handled client-side via a
// timeout on the receiving end, not by a second signal from here.
export async function sendTypingSignal(roomId: string) {
  const session = await auth();
  if (!session?.user?.id) return;

  const access = await getRoomAccess(roomId, session.user.id);
  if (!access?.canPost) return;

  publishToRoom(roomId, { type: "typing", userId: session.user.id, name: session.user.name ?? "Någon" });
}

export async function startDirectMessage(recipientUserId: string, firstMessage: string): Promise<{ roomId: string }> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const roomId = await findOrCreateDmRoom(session.user.id, recipientUserId);
  await sendRoomMessage(roomId, firstMessage);
  return { roomId };
}

// Opens (or creates) a DM room without requiring a first message, for
// starting a conversation directly from the messages sidebar — the room
// is empty until the user actually sends something from the composer.
export async function openDirectMessage(recipientUserId: string): Promise<{ roomId: string }> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const roomId = await findOrCreateDmRoom(session.user.id, recipientUserId);
  revalidatePath("/messages");
  return { roomId };
}

export async function searchUsersForDm(query: string): Promise<{ id: string; name: string | null; image: string | null }[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const trimmed = query.trim();
  if (!trimmed) return [];

  return prisma.user.findMany({
    where: {
      id: { not: session.user.id },
      showProfile: true,
      name: { contains: trimmed, mode: "insensitive" },
    },
    select: { id: true, name: true, image: true },
    take: 8,
    orderBy: { name: "asc" },
  });
}

export async function createGroupChat(
  memberIds: string[],
  name?: string,
  firstMessage?: string
): Promise<{ roomId: string }> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  if (memberIds.length === 0) throw new Error("A group needs at least one other member");

  const roomId = await createGroupRoom(session.user.id, memberIds, name);
  if (firstMessage?.trim()) {
    await sendRoomMessage(roomId, firstMessage.trim());
  }
  revalidatePath("/messages");
  return { roomId };
}

export async function createChannelRoom(params: {
  projectId?: string;
  organisationId?: string;
  name: string;
  description?: string;
  postingPolicy?: RoomPostingPolicy;
}) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  if (params.projectId) {
    const role = await getProjectRole(params.projectId, userId);
    if (!(role && isLeadRole(role))) throw new Error("Only admins can create channels");
  } else if (params.organisationId) {
    const [member, org] = await Promise.all([
      prisma.organisationMember.findUnique({
        where: { organisationId_userId: { organisationId: params.organisationId, userId } },
      }),
      prisma.organisation.findUnique({ where: { id: params.organisationId }, select: { ownerId: true } }),
    ]);
    const isLead = org?.ownerId === userId || member?.role === "ADMIN";
    if (!isLead) throw new Error("Only admins can create channels");
  } else {
    throw new Error("Channel must belong to a project or organisation");
  }

  const safeName = params.name
    .trim()
    .toLowerCase()
    .replace(/[^a-zåäö0-9-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
  if (!safeName) throw new Error("Invalid channel name");

  const maxOrder = await prisma.room.aggregate({
    where: { projectId: params.projectId, organisationId: params.organisationId },
    _max: { order: true },
  });

  const room = await prisma.room.create({
    data: {
      type: params.projectId ? "PROJECT_CHANNEL" : "ORG_CHANNEL",
      projectId: params.projectId,
      organisationId: params.organisationId,
      name: safeName,
      description: params.description,
      postingPolicy: params.postingPolicy ?? "ALL_MEMBERS",
      order: (maxOrder._max.order ?? 0) + 1,
    },
  });

  revalidatePath("/messages");
  return room;
}

export async function toggleReaction(messageId: string, roomId: string, emoji: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const access = await getRoomAccess(roomId, session.user.id);
  if (!access?.canRead) throw new Error("Forbidden");

  const existing = await prisma.messageReaction.findUnique({
    where: { messageId_userId_emoji: { messageId, userId: session.user.id, emoji } },
  });

  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.messageReaction.create({ data: { messageId, userId: session.user.id, emoji } });
  }

  revalidatePath(`/messages/${roomId}`);
  revalidatePath("/feed");
}

// Only the original author may edit their own message, and only while it
// hasn't been soft-deleted. Deletion is modeled as an "update" too (deletedAt
// set, body cleared) so the client can reuse the same SSE event type — see
// publishToRoom below.
export async function editRoomMessage(roomId: string, messageId: string, rawBody: string, topicTitle?: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const body = sanitizeMessage(rawBody);
  const existing = await prisma.message.findUnique({ where: { id: messageId } });
  if (!existing || existing.roomId !== roomId) throw new Error("Not found");
  if (existing.authorId !== session.user.id) throw new Error("Forbidden");
  if (existing.deletedAt) throw new Error("Message deleted");
  // A heading can be changed, not added or taken away.
  const title = existing.title && topicTitle !== undefined ? cleanTitle(topicTitle) || existing.title : existing.title;
  assertValidBody(body, !!title);

  const message = await prisma.message.update({
    where: { id: messageId },
    data: { title, body, editedAt: new Date() },
    include: MESSAGE_INCLUDE,
  });

  void indexMessage({
    id: message.id,
    roomId,
    body: htmlToPreviewText(withTitle(message)),
    authorName: message.author.name ?? "Någon",
    createdAt: Math.floor(message.createdAt.getTime() / 1000),
  });

  publishToRoom(roomId, { type: "updated", message });
  revalidatePath(`/messages/${roomId}`);
}

export async function deleteRoomMessage(roomId: string, messageId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const existing = await prisma.message.findUnique({ where: { id: messageId } });
  if (!existing || existing.roomId !== roomId) throw new Error("Not found");
  if (existing.authorId !== session.user.id) throw new Error("Forbidden");

  const message = await prisma.message.update({
    where: { id: messageId },
    data: { title: null, body: "", deletedAt: new Date() },
    include: MESSAGE_INCLUDE,
  });

  void deleteDocument("messages", messageId);

  publishToRoom(roomId, { type: "updated", message });
  revalidatePath(`/messages/${roomId}`);
}

// "Gör till uppgift" (#970): a topic in a project's forum becomes an ordinary
// card in Att göra, through the board's own createCard and as the person who
// pressed. The card links back to the topic, which is also how a second press
// finds the card instead of making another.
export async function topicToCard(messageId: string): Promise<{ href: string } | { error: true }> {
  const session = await auth();
  if (!session?.user?.id) return { error: true };
  const topic = await prisma.message.findFirst({
    where: { id: messageId, threadParentId: null, hiddenAt: null, deletedAt: null, room: { type: "PROJECT_CHANNEL" } },
    select: { title: true, body: true, roomId: true, room: { select: { projectId: true, project: { select: { slug: true } } } } },
  });
  const slug = topic?.room.project?.slug;
  if (!topic || !slug || !topic.room.projectId || !(await isRealMember(topic.room.projectId, session.user.id))) return { error: true };

  const link = `/messages/${topic.roomId}?m=${messageId}`;
  const existing = await prisma.kanbanCard.findFirst({ where: { projectSlug: slug, description: { contains: link } }, select: { id: true } });
  if (existing) return { href: `/projects/${slug}/tasks?card=${existing.id}` };

  const { heading, rest } = topicLines(topic);
  if (!heading) return { error: true };
  const description = [rest.slice(0, 2000), `Från forumet: ${process.env.NEXTAUTH_URL ?? "https://goodtribes.org"}${link}`].filter(Boolean).join("\n\n");
  await createCard(slug, heading, "TODO", description, undefined, undefined, undefined, undefined, undefined, FALLBACK_CARD_CATEGORY);
  const card = await prisma.kanbanCard.findFirst({ where: { projectSlug: slug, description: { contains: link } }, select: { id: true } });
  return card ? { href: `/projects/${slug}/tasks?card=${card.id}` } : { error: true };
}

export async function markRoomRead(roomId: string) {
  const session = await auth();
  if (!session?.user?.id) return;

  const lastReadAt = await markRoomReadDb(roomId, session.user.id);
  publishToRoom(roomId, { type: "read", userId: session.user.id, lastReadAt: lastReadAt.toISOString() });
  revalidatePath("/messages");
}

// roomId scopes to "search within this room" (access re-checked live, same
// as opening the room itself); omitted, it searches every room the caller
// currently belongs to (see getSearchableRoomIds — computed fresh per call,
// never cached, so losing access to a room stops surfacing it immediately).
export async function searchRoomMessages(
  query: string,
  roomId?: string
): Promise<{ id: string; roomId: string; body: string; authorName: string; createdAt: number }[]> {
  const session = await auth();
  if (!session?.user?.id || query.trim().length < 2) return [];

  let roomIds: string[];
  if (roomId) {
    const access = await getRoomAccess(roomId, session.user.id);
    if (!access?.canRead) return [];
    roomIds = [roomId];
  } else {
    roomIds = await getSearchableRoomIds(session.user.id);
    if (roomIds.length === 0) return [];
  }

  return searchMessages(query, roomIds);
}
