"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { MAX_INTRO, MAX_TITLE, newFormSlug, parseQuestions } from "@/lib/projectForms";

// Formulär (#477), the leads' side: make, edit, close/open, delete a form and
// mark an answer handled. Leads and site admins only, like the inbox.

type Result = { ok: true } | { error: string };

async function leadOf(projectId: string): Promise<string | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const ok = (await hasProjectRole(projectId, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId));
  return ok ? userId : null;
}

async function formForLead(formId: string) {
  const form = await prisma.projectForm.findUnique({ where: { id: formId }, select: { id: true, projectId: true, project: { select: { slug: true } } } });
  if (!form) return null;
  return (await leadOf(form.projectId)) ? form : null;
}

function refresh(slug: string, formId?: string) {
  revalidatePath(`/projects/${slug}/formular`);
  if (formId) revalidatePath(`/projects/${slug}/formular/${formId}`);
  revalidatePath(`/projects/${slug}/inkorg`);
}

export async function createForm(projectSlug: string, title: string): Promise<{ id: string } | { error: string }> {
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) return { error: "notFound" };
  const userId = await leadOf(project.id);
  if (!userId) return { error: "forbidden" };
  const clean = title.trim().slice(0, MAX_TITLE);
  if (!clean) return { error: "titleRequired" };
  const form = await prisma.projectForm.create({
    data: {
      projectId: project.id,
      slug: newFormSlug(),
      title: clean,
      questions: [],
      createdById: userId,
    },
    select: { id: true },
  });
  refresh(projectSlug);
  return { id: form.id };
}

export async function saveForm(
  formId: string,
  input: { title: string; intro: string; askContact: boolean; questions: unknown },
): Promise<Result> {
  const form = await formForLead(formId);
  if (!form) return { error: "forbidden" };
  const title = input.title.trim().slice(0, MAX_TITLE);
  if (!title) return { error: "titleRequired" };
  await prisma.projectForm.update({
    where: { id: formId },
    data: {
      title,
      intro: input.intro.trim().slice(0, MAX_INTRO) || null,
      askContact: input.askContact === true,
      questions: parseQuestions(input.questions),
    },
  });
  refresh(form.project.slug, formId);
  return { ok: true };
}

export async function setFormClosed(formId: string, closed: boolean): Promise<Result> {
  const form = await formForLead(formId);
  if (!form) return { error: "forbidden" };
  await prisma.projectForm.update({ where: { id: formId }, data: { closedAt: closed ? new Date() : null } });
  refresh(form.project.slug, formId);
  return { ok: true };
}

export async function deleteForm(formId: string): Promise<Result> {
  const form = await formForLead(formId);
  if (!form) return { error: "forbidden" };
  await prisma.projectForm.delete({ where: { id: formId } });
  refresh(form.project.slug);
  return { ok: true };
}

export async function setResponseHandled(responseId: string, handled: boolean): Promise<Result> {
  const res = await prisma.projectFormResponse.findUnique({ where: { id: responseId }, select: { formId: true } });
  if (!res) return { error: "notFound" };
  const form = await formForLead(res.formId);
  if (!form) return { error: "forbidden" };
  await prisma.projectFormResponse.update({ where: { id: responseId }, data: { handledAt: handled ? new Date() : null } });
  refresh(form.project.slug, form.id);
  return { ok: true };
}
