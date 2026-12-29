"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { MAX_FAQ_ANSWER, MAX_FAQ_QUESTION } from "@/lib/projectConversation";

type Result = { ok: true } | { error: string };

async function projectFor(slug: string) {
  return prisma.project.findUnique({ where: { slug }, select: { id: true, title: true } });
}

// Leads (and site admins) write the FAQ.
async function requireLead(slug: string) {
  const session = await auth();
  const userId = session?.user?.id;
  const project = await projectFor(slug);
  if (!userId || !project) return null;
  const lead = isLeadRole(await getProjectRole(project.id, userId)) || (await isSiteAdmin(userId));
  return lead ? { userId, project } : null;
}

// A lead writes a new question and answer, or answers/edits one. Answering
// a visitor's question for the first time tells them.
export async function saveFaq(slug: string, input: { id: string | null; question: string; answer: string }): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const question = input.question.trim();
  const answer = input.answer.trim();
  if (!question || !answer) return { error: "empty" };
  if (question.length > MAX_FAQ_QUESTION || answer.length > MAX_FAQ_ANSWER) return { error: "tooLong" };

  if (input.id) {
    const existing = await prisma.projectFaq.findUnique({ where: { id: input.id }, select: { projectId: true, answer: true, askedById: true } });
    if (!existing || existing.projectId !== ctx.project.id) return { error: "notFound" };
    await prisma.projectFaq.update({ where: { id: input.id }, data: { question, answer, answeredAt: existing.answer ? undefined : new Date() } });
    if (!existing.answer && existing.askedById && existing.askedById !== ctx.userId) {
      await createNotification({ userId: existing.askedById, type: "project_faq_answered", title: `Teamet bakom ${ctx.project.title} har svarat på din fråga`, body: question.slice(0, 140), url: `/projects/${slug}#fragor` });
    }
  } else {
    const last = await prisma.projectFaq.aggregate({ where: { projectId: ctx.project.id }, _max: { order: true } });
    await prisma.projectFaq.create({ data: { projectId: ctx.project.id, question, answer, answeredAt: new Date(), order: (last._max.order ?? 0) + 1 } });
  }
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

export async function deleteFaq(slug: string, id: string): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const res = await prisma.projectFaq.deleteMany({ where: { id, projectId: ctx.project.id } });
  if (res.count === 0) return { error: "notFound" };
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}

// ↑/↓ in the lead's list, like the footer and hero editors.
export async function moveFaq(slug: string, id: string, dir: -1 | 1): Promise<Result> {
  const ctx = await requireLead(slug);
  if (!ctx) return { error: "forbidden" };
  const list = await prisma.projectFaq.findMany({ where: { projectId: ctx.project.id, answer: { not: null } }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = list.findIndex((f) => f.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  await prisma.$transaction(list.map((f, k) => prisma.projectFaq.update({ where: { id: f.id }, data: { order: k } })));
  revalidatePath(`/projects/${slug}`);
  return { ok: true };
}
