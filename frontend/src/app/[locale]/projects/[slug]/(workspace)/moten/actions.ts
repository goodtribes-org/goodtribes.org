"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { createDecision } from "@/lib/decisions";
import { cardPhaseFor } from "@/lib/phaseWork";
import {
  MAX_ITEM_DETAIL,
  MAX_ITEM_TITLE,
  MAX_MEETING_TITLE,
  MAX_NOTES,
  meetingForMember,
  parseMeetingDate,
  suggestFromMeeting,
  validCardCategory,
  type MeetingItemKindValue,
} from "@/lib/meetings";
import { createCard } from "../kanban/actions";

// Möten (#483). The person always comes from the session; only real members
// (not followers) of the meeting's project get anywhere.

type Fail = { error: "forbidden" | "invalid" | "not_found" | "taken" | "empty" | "failed" | "not_configured" | "mode" | "rate_limited" | "budget_exceeded" };

async function me() {
  return (await auth())?.user?.id ?? null;
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const refresh = (slug: string, meetingId?: string) => {
  revalidatePath(`/projects/${slug}/moten`);
  revalidatePath(`/projects/${slug}/tidslinje`);
  if (meetingId) revalidatePath(`/projects/${slug}/moten/${meetingId}`);
};

export async function createMeeting(slug: string, input: { title: string; heldOn: string }): Promise<{ id: string } | Fail> {
  const userId = await me();
  if (!userId) return { error: "forbidden" };
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) return { error: "not_found" };
  const role = await getProjectRole(project.id, userId);
  if (!role || role === "FOLLOWER") return { error: "forbidden" };
  const title = clean(input.title, MAX_MEETING_TITLE);
  const heldOn = parseMeetingDate(input.heldOn);
  if (!title || !heldOn) return { error: "invalid" };
  const m = await prisma.projectMeeting.create({ data: { projectId: project.id, title, heldOn, createdById: userId }, select: { id: true } });
  refresh(slug);
  return { id: m.id };
}

export async function saveMeeting(meetingId: string, input: { title: string; heldOn: string; notes: string }): Promise<{ ok: true } | Fail> {
  const userId = await me();
  const meeting = userId ? await meetingForMember(meetingId, userId) : null;
  if (!meeting) return { error: "forbidden" };
  const title = clean(input.title, MAX_MEETING_TITLE);
  const heldOn = parseMeetingDate(input.heldOn);
  if (!title || !heldOn || typeof input.notes !== "string") return { error: "invalid" };
  await prisma.projectMeeting.update({ where: { id: meeting.id }, data: { title, heldOn, notes: input.notes.slice(0, MAX_NOTES) } });
  refresh(meeting.project.slug, meeting.id);
  return { ok: true };
}

// The one who wrote it down, or a lead. Decisions and cards it gave rise to stay.
export async function deleteMeeting(meetingId: string): Promise<{ ok: true } | Fail> {
  const userId = await me();
  const meeting = userId ? await meetingForMember(meetingId, userId) : null;
  if (!meeting) return { error: "forbidden" };
  if (meeting.createdById !== userId && !isLeadRole(meeting.role)) return { error: "forbidden" };
  await prisma.projectMeeting.delete({ where: { id: meeting.id } });
  refresh(meeting.project.slug);
  return { ok: true };
}

export async function suggestMeetingItems(meetingId: string): Promise<{ count: number } | Fail> {
  const userId = await me();
  const meeting = userId ? await meetingForMember(meetingId, userId) : null;
  if (!userId || !meeting) return { error: "forbidden" };
  const res = await suggestFromMeeting(meeting.id, userId);
  if (!res.ok) return { error: res.reason };
  refresh(meeting.project.slug, meeting.id);
  return { count: res.count };
}

// Makes the decision (decided by the one who approves) or the card (through
// the board's own createCard, so its rules apply). Returns what was created.
async function realize(
  userId: string,
  meeting: { project: { slug: string; phase: Parameters<typeof cardPhaseFor>[0] } },
  kind: MeetingItemKindValue,
  input: { title: string; detail: string | null; category: string | null },
): Promise<{ decisionId?: string; cardId?: string } | null> {
  if (kind === "DECISION") {
    const res = await createDecision(userId, meeting.project.slug, { title: input.title, why: input.detail ?? undefined, phase: cardPhaseFor(meeting.project.phase) });
    return res.ok && res.id ? { decisionId: res.id } : null;
  }
  const res = await createCard(meeting.project.slug, input.title, "TODO", input.detail ?? undefined, undefined, undefined, undefined, undefined, undefined, input.category ?? "strategi");
  return "cardId" in res && res.cardId ? { cardId: res.cardId } : null;
}

export async function acceptMeetingItem(itemId: string, input: { title: string; detail: string; category?: string }): Promise<{ ok: true } | Fail> {
  const userId = await me();
  if (!userId || typeof itemId !== "string") return { error: "forbidden" };
  const item = await prisma.meetingItem.findUnique({ where: { id: itemId }, select: { id: true, kind: true, meetingId: true, category: true } });
  if (!item) return { error: "not_found" };
  const meeting = await meetingForMember(item.meetingId, userId);
  if (!meeting) return { error: "forbidden" };
  const title = clean(input.title, MAX_ITEM_TITLE);
  if (!title) return { error: "invalid" };
  const detail = clean(input.detail, MAX_ITEM_DETAIL) || null;
  const category = item.kind === "CARD" ? validCardCategory(input.category) ?? item.category ?? "strategi" : null;

  // Claim it first, so two people approving at once make one decision, not two.
  const claimed = await prisma.meetingItem.updateMany({
    where: { id: item.id, status: "OPEN" },
    data: { status: "ACCEPTED", title, detail, category, handledById: userId, handledAt: new Date() },
  });
  if (claimed.count === 0) return { error: "taken" };
  const made = await realize(userId, meeting, item.kind, { title, detail, category });
  if (!made) {
    await prisma.meetingItem.update({ where: { id: item.id }, data: { status: "OPEN", handledById: null, handledAt: null } });
    return { error: "failed" };
  }
  await prisma.meetingItem.update({ where: { id: item.id }, data: made });
  refresh(meeting.project.slug, meeting.id);
  return { ok: true };
}

export async function dismissMeetingItem(itemId: string): Promise<{ ok: true } | Fail> {
  const userId = await me();
  if (!userId || typeof itemId !== "string") return { error: "forbidden" };
  const item = await prisma.meetingItem.findUnique({ where: { id: itemId }, select: { meetingId: true } });
  if (!item) return { error: "not_found" };
  const meeting = await meetingForMember(item.meetingId, userId);
  if (!meeting) return { error: "forbidden" };
  const res = await prisma.meetingItem.updateMany({ where: { id: itemId, status: "OPEN" }, data: { status: "DISMISSED", handledById: userId, handledAt: new Date() } });
  if (res.count === 0) return { error: "taken" };
  refresh(meeting.project.slug, meeting.id);
  return { ok: true };
}

// A decision or card added straight from the meeting, without the coach.
export async function addMeetingItem(
  meetingId: string,
  input: { kind: MeetingItemKindValue; title: string; detail: string; category?: string },
): Promise<{ ok: true } | Fail> {
  const userId = await me();
  const meeting = userId ? await meetingForMember(meetingId, userId) : null;
  if (!userId || !meeting) return { error: "forbidden" };
  if (input.kind !== "DECISION" && input.kind !== "CARD") return { error: "invalid" };
  const title = clean(input.title, MAX_ITEM_TITLE);
  if (!title) return { error: "invalid" };
  const detail = clean(input.detail, MAX_ITEM_DETAIL) || null;
  const category = input.kind === "CARD" ? validCardCategory(input.category) ?? "strategi" : null;
  const made = await realize(userId, meeting, input.kind, { title, detail, category });
  if (!made) return { error: "failed" };
  await prisma.meetingItem.create({
    data: { meetingId: meeting.id, kind: input.kind, status: "ACCEPTED", title, detail, category, fromCoach: false, handledById: userId, handledAt: new Date(), ...made },
  });
  refresh(meeting.project.slug, meeting.id);
  return { ok: true };
}
