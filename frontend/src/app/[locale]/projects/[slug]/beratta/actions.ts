"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditProjectContent, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { invalidateListCache, PROJECTS_LIST_TAG } from "@/lib/listCache";
import { createNotification } from "@/lib/notify";
import { toProxyUrl } from "@/lib/storageUrl";
import { ASK_PAUSE_MS, checkStoryText, cleanHeading, isStoryColor, isStoryKind } from "@/lib/storyRules";

// Hjälpen att berätta (#968). Every real member may tell; what a lead tells is
// on the page at once, what a member tells waits for a lead. The picture and
// the colour are the leads'. No AI anywhere here.

export type StoryResult = { ok: true; waits?: boolean } | { error: "forbidden" | "not_found" | "empty" | "tooLong" | "invalid" };

async function access(slug: string) {
  const userId = (await auth())?.user?.id;
  if (!userId) return null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, title: true, removedAt: true } });
  if (!project || project.removedAt) return null;
  const [member, lead] = await Promise.all([isRealMember(project.id, userId), canEditProjectContent(project.id, userId)]);
  return member || lead ? { userId, project, lead } : null;
}

const refresh = (slug: string) => revalidatePath(`/projects/${slug}`, "layout");
const pause = () => new Date(Date.now() + ASK_PAUSE_MS);

export async function addStoryPart(slug: string, input: { kind: string; text: string; heading?: string }): Promise<StoryResult> {
  const me = await access(slug);
  if (!me) return { error: "forbidden" };
  if (!isStoryKind(input?.kind)) return { error: "invalid" };
  const kind = input.kind;
  const check = checkStoryText(input.text);
  if (!check.ok) return { error: check.error };
  const { project, userId, lead } = me;
  await prisma.$transaction([
    prisma.projectStoryPart.create({ data: { projectId: project.id, kind, text: check.text, heading: cleanHeading(input.heading), authorId: userId, approvedAt: lead ? new Date() : null } }),
    prisma.project.update({ where: { id: project.id }, data: { storyAskAfter: pause() } }),
  ]);
  if (!lead) {
    const [t, author, leads] = await Promise.all([
      getTranslations("ProjectStory"),
      prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
      prisma.projectMember.findMany({ where: { projectId: project.id, role: { in: PROJECT_LEAD_ROLES } }, select: { userId: true } }),
    ]);
    await Promise.all(leads.map((l) => createNotification({
      userId: l.userId,
      type: "story_part",
      title: t("notifyTitle", { name: author?.name?.trim() || t("someone"), project: project.title }),
      body: check.text.slice(0, 280),
      url: `/projects/${slug}/beratta`,
    })));
  }
  refresh(slug);
  return { ok: true, waits: !lead };
}

/** "Lägg till" on what a member wrote. */
export async function approveStoryPart(slug: string, id: string): Promise<StoryResult> {
  const me = await access(slug);
  if (!me?.lead) return { error: "forbidden" };
  const { count } = await prisma.projectStoryPart.updateMany({ where: { id: String(id), projectId: me.project.id, approvedAt: null }, data: { approvedAt: new Date() } });
  if (count === 0) return { error: "not_found" };
  refresh(slug);
  return { ok: true };
}

// A lead may change or remove any part; the writer their own, until it is on the page.
const mayChange = (me: { userId: string; lead: boolean; project: { id: string } }, id: string) => ({
  id: String(id),
  projectId: me.project.id,
  ...(me.lead ? {} : { authorId: me.userId, approvedAt: null }),
});

export async function changeStoryPart(slug: string, id: string, input: { text: string; heading?: string }): Promise<StoryResult> {
  const me = await access(slug);
  if (!me) return { error: "forbidden" };
  const check = checkStoryText(input?.text);
  if (!check.ok) return { error: check.error };
  const { count } = await prisma.projectStoryPart.updateMany({ where: mayChange(me, id), data: { text: check.text, heading: cleanHeading(input.heading) } });
  if (count === 0) return { error: "not_found" };
  refresh(slug);
  return { ok: true };
}

export async function removeStoryPart(slug: string, id: string): Promise<StoryResult> {
  const me = await access(slug);
  if (!me) return { error: "forbidden" };
  const { count } = await prisma.projectStoryPart.deleteMany({ where: mayChange(me, id) });
  if (count === 0) return { error: "not_found" };
  refresh(slug);
  return { ok: true };
}

/** "Inte nu": nobody in the project is asked again for a week. */
export async function pauseStoryQuestion(slug: string): Promise<StoryResult> {
  const me = await access(slug);
  if (!me) return { error: "forbidden" };
  await prisma.project.update({ where: { id: me.project.id }, data: { storyAskAfter: pause() } });
  refresh(slug);
  return { ok: true };
}

export async function setStoryColor(slug: string, color: string): Promise<StoryResult> {
  const me = await access(slug);
  if (!me?.lead) return { error: "forbidden" };
  if (!isStoryColor(color)) return { error: "invalid" };
  await prisma.project.update({ where: { id: me.project.id }, data: { storyColor: color } });
  refresh(slug);
  return { ok: true };
}

export async function setStoryPicture(slug: string, url: string): Promise<StoryResult> {
  const me = await access(slug);
  if (!me?.lead) return { error: "forbidden" };
  // Only a picture uploaded here, never an address someone sends in.
  if (typeof url !== "string" || !/^\/storage\/[\w/.-]+$/.test(toProxyUrl(url)) || url.includes("..")) return { error: "invalid" };
  await prisma.project.update({ where: { id: me.project.id }, data: { imageUrl: url } });
  invalidateListCache(PROJECTS_LIST_TAG);
  refresh(slug);
  return { ok: true };
}
